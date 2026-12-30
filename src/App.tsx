import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from './lib/firebase';
import {
  BED,
  bounds,
  build,
  quarterTurn,
  scaled,
  stl,
  threeMF,
  utf8,
  volume,
  zip,
} from './core';
import {
  changePrompt,
  designPrompt,
  EXAMPLE_SPEC,
  FILAMENTS,
  FINISH,
  mergeParams,
  mm,
  normParams,
  num2,
  planPrompt,
  refinePrompt,
  REFS,
  RequestInputs,
  resolveModel,
  slug,
  SOURCES,
  varsOf,
} from './prompts';
import {
  createCentauriPrinterGroup,
  createContactShadowTexture,
} from './printerScene';
import {
  BoundingBox,
  GroundingSource,
  HistoryItem,
  MeshData,
  PartParam,
  PartSpec,
  PhotoMeasures,
} from './types';

function store(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* optional */
  }
}

function recall(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

async function blobToBase64(blob: Blob): Promise<{ mimeType: string; data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      const data = comma !== -1 ? res.slice(comma + 1) : res;
      resolve({
        mimeType: blob.type || 'image/jpeg',
        data,
      });
    };
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.readAsDataURL(blob);
  });
}

function base64ToFile(base64: string, mimeType: string, filename: string): File {
  const byteString = atob(base64);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }
  return new File([ab], filename, { type: mimeType });
}

interface PendingPlan {
  inp: RequestInputs;
  name: string;
  summary: string;
  params: PartParam[];
}

interface MeasurePoint {
  x: number;
  y: number;
}

interface MeasureLine {
  label: string;
  pts: MeasurePoint[];
}

const ERR: Record<string, string> = {
  credits_depleted:
    'Your Gemini API prepayment credits are depleted. Please add credits in AI Studio (ai.studio/projects) or select another funded API key in Settings > Secrets.',
  not_granted:
    'Check your Gemini API key in the Settings > Secrets panel to design new parts.',
  sampling_disabled: 'AI design generation is not available on this account.',
  rate_limited:
    'Rate limit or quota reached. Wait a minute, or select a billing-enabled API key in Settings > Secrets.',
  session_expired: 'You are signed out. Sign in again, then try again.',
  image_rejected: 'That photo could not be used. Try a JPEG or PNG under 20 MB.',
  images_unavailable: 'Photos cannot be sent from this view. Describe the part in words instead.',
  refused: 'The model declined that request. Change the description and try again.',
  invalid_json: 'The design came back in a form this page could not read. Try again.',
  empty_completion: 'No design came back. Try a simpler description.',
  prompt_too_large: 'That description is too long. Shorten it and try again.',
};

const HOME_VIEW: [number, number] = [-Math.PI / 3.2, 0.42];
const Z_UP = new THREE.Vector3(0, 0, 1);
const ORIGIN = new THREE.Vector3(0, 0, 0);
const M4 = new THREE.Matrix4();
const _scratchVec = new THREE.Vector3();
const _scratchRight = new THREE.Vector3();
const _scratchUp = new THREE.Vector3();
const _scratchYaw = new THREE.Quaternion();
const _scratchPitch = new THREE.Quaternion();

const HISTORY_STORAGE_KEY = 'cpm3.history';

function loadLocalHistory(): HistoryItem[] {
  try {
    const raw = recall(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    /* ignore */
  }
  return [];
}

export default function App() {
  const [spec, setSpec] = useState<PartSpec>(() => {
    try {
      const saved = JSON.parse(recall('cpm3.spec') || 'null');
      if (saved && typeof saved === 'object' && saved.model) return saved;
    } catch {
      /* fallback */
    }
    return EXAMPLE_SPEC;
  });

  const [history, setHistory] = useState<HistoryItem[]>(() => loadLocalHistory());
  const [user, setUser] = useState<User | null>(null);
  const [authStatusText, setAuthStatusText] = useState<string>('');
  const tokenRef = useRef<string | null>(null);

  const [color, setColor] = useState<string>(() => {
    const saved = recall('cpm2.color');
    return saved && FILAMENTS.some((f) => f[1] === saved) ? saved : FILAMENTS[0][1];
  });

  const [finish, setFinish] = useState<string>(() => {
    const saved = recall('cpm2.finish');
    return saved && FINISH[saved] ? saved : 'satin';
  });

  const [wholeBed, setWholeBed] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [lockProportions, setLockProportions] = useState(true);
  const [confirmPlan, setConfirmPlan] = useState(true);
  const [refinePass, setRefinePass] = useState(true);
  const [useSearchGrounding, setUseSearchGrounding] = useState(true);

  const [promptText, setPromptText] = useState<string>(() => recall('cpm.prompt') || '');
  const [changeText, setChangeText] = useState('');
  const [refSizeText, setRefSizeText] = useState('');

  // Search Grounding lookup state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchingSpecs, setSearchingSpecs] = useState(false);
  const [searchResult, setSearchResult] = useState<{
    text: string;
    sources: GroundingSource[];
  } | null>(null);

  // Image Studio (gemini-nano-banana-2.1) state
  const [imgPrompt, setImgPrompt] = useState('');
  const [imgAspectRatio, setImgAspectRatio] = useState('1:1');
  const [imgSize, setImgSize] = useState('1K');
  const [imgBusy, setImgBusy] = useState(false);
  const [imgStatus, setImgStatus] = useState<{ text: string; bad?: boolean }>({ text: '' });
  const [generatedImg, setGeneratedImg] = useState<{
    url: string;
    base64: string;
    mimeType: string;
    caption: string;
  } | null>(null);

  const [dimXText, setDimXText] = useState('');
  const [dimYText, setDimYText] = useState('');
  const [dimZText, setDimZText] = useState('');

  const [box, setBox] = useState<BoundingBox | null>(null);
  const [factor, setFactor] = useState<number | null>(1);
  const [turned, setTurned] = useState(false);
  const [volCm3, setVolCm3] = useState('0.0');
  const [triCountK, setTriCountK] = useState(0);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });
  const [paramStatus, setParamStatus] = useState<{ text: string; bad?: boolean }>({ text: '' });
  const [saveStatus, setSaveStatus] = useState<{ text: string; bad?: boolean }>({ text: '' });
  const [saving, setSaving] = useState(false);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [measures, setMeasures] = useState<PhotoMeasures | null>(null);
  const [measureModalOpen, setMeasureModalOpen] = useState(false);

  const [pendingPlan, setPendingPlan] = useState<PendingPlan | null>(null);

  // Mutable geometry & Three.js refs
  const geomStateRef = useRef<{
    spec: PartSpec;
    orig: Float32Array | null;
    base: Float32Array | null;
    idx: Uint32Array | null;
    scale: [number, number, number];
    factor: number | null;
    pos: Float32Array | null;
    box: BoundingBox | null;
    cell: number;
    wholeBed: boolean;
    turned: boolean;
    color: string;
    finish: string;
  }>({
    spec,
    orig: null,
    base: null,
    idx: null,
    scale: [1, 1, 1],
    factor: 1,
    pos: null,
    box: null,
    cell: 0.4,
    wholeBed: false,
    turned: false,
    color,
    finish,
  });

  const viewRef = useRef<HTMLDivElement | null>(null);
  const tagXRef = useRef<HTMLDivElement | null>(null);
  const tagYRef = useRef<HTMLDivElement | null>(null);
  const tagZRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const planBoxRef = useRef<HTMLDivElement | null>(null);

  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    bed: THREE.Group;
    dims: THREE.Group;
    contactShadow: THREE.Mesh;
    mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
    sun: THREE.DirectionalLight;
    q: THREE.Quaternion;
    goalQ: THREE.Quaternion;
    dist: number;
    goalDist: number;
    target: THREE.Vector3;
    goalTarget: THREE.Vector3;
    anchors: { x?: THREE.Vector3; y?: THREE.Vector3; z?: THREE.Vector3 };
    isSoftwareGl: boolean;
    requestRender: () => void;
    drawBed: () => void;
    drawDims: () => void;
    frame: () => void;
    paint: () => void;
    setView: (az: number, el: number, instant?: boolean) => void;
    homeView: (instant?: boolean) => void;
    placeCamera: () => void;
    resize: () => void;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const rebuildSeqRef = useRef<{ timer: number | null; seq: number }>({ timer: null, seq: 0 });

  // Measure modal refs & state
  const mwrapRef = useRef<HTMLDivElement | null>(null);
  const mcanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [refTypeIdx, setRefTypeIdx] = useState(0);
  const [refCustomVal, setRefCustomVal] = useState('');
  const [measureItems, setMeasureItems] = useState<MeasureLine[]>([]);
  const [measureMode, setMeasureMode] = useState<'ref' | 'measure' | 'idle'>('ref');
  const [refPts, setRefPts] = useState<MeasurePoint[]>([]);

  const mStateRef = useRef<{
    img: HTMLImageElement | null;
    ref: MeasurePoint[];
    items: MeasureLine[];
    mode: 'ref' | 'measure' | 'idle';
    activeIdx: number | null;
    drag: { p: MeasurePoint; dx: number; dy: number } | null;
    s: number;
    refTypeIdx: number;
    refCustomVal: string;
  }>({
    img: null,
    ref: [],
    items: [],
    mode: 'ref',
    activeIdx: null,
    drag: null,
    s: 1,
    refTypeIdx: 0,
    refCustomVal: '',
  });

  // Persist History to localStorage & optionally Cloud SQL
  function recordHistoryEntry(targetSpec: PartSpec, boxSize: [number, number, number]) {
    const dimsStr = `${mm(boxSize[0])} × ${mm(boxSize[1])} × ${mm(boxSize[2])} mm`;
    const newItem: HistoryItem = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: targetSpec.name || 'Part',
      summary: targetSpec.summary || '',
      dimensionsText: dimsStr,
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      spec: JSON.parse(JSON.stringify(targetSpec)),
    };

    setHistory((prev) => {
      // Avoid duplicate consecutive entries with identical model & params
      const filtered = prev.filter(
        (h) =>
          !(
            h.name === newItem.name &&
            h.dimensionsText === newItem.dimensionsText &&
            JSON.stringify(h.spec.params) === JSON.stringify(newItem.spec.params)
          )
      );
      const next = [newItem, ...filtered].slice(0, 25);
      store(HISTORY_STORAGE_KEY, JSON.stringify(next));
      return next;
    });

    // Sync to Cloud SQL if user is authenticated
    if (tokenRef.current) {
      fetch('/api/parts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({
          name: newItem.name,
          summary: newItem.summary,
          dimensionsText: newItem.dimensionsText,
          spec: newItem.spec,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.part?.id) {
            setHistory((prev) => {
              const updated = prev.map((it) =>
                it.id === newItem.id ? { ...it, cloudId: data.part.id } : it
              );
              store(HISTORY_STORAGE_KEY, JSON.stringify(updated));
              return updated;
            });
          }
        })
        .catch(() => {
          /* local history already saved */
        });
    }
  }

  // Listen to Firebase Auth state and load Cloud SQL parts
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const tok = await currentUser.getIdToken();
          tokenRef.current = tok;
          const res = await fetch('/api/parts', {
            headers: { Authorization: `Bearer ${tok}` },
          });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.parts) && data.parts.length > 0) {
              const cloudItems: HistoryItem[] = [];
              data.parts.forEach(
                (row: {
                  id: number;
                  name: string;
                  summary: string;
                  dimensionsText: string;
                  specJson: string;
                  createdAt: string;
                }) => {
                  try {
                    const parsedSpec = JSON.parse(row.specJson);
                    if (parsedSpec && parsedSpec.model) {
                      cloudItems.push({
                        id: `cloud_${row.id}`,
                        cloudId: row.id,
                        name: row.name,
                        summary: row.summary,
                        dimensionsText: row.dimensionsText,
                        savedAt: new Date(row.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        }),
                        spec: parsedSpec,
                      });
                    }
                  } catch {
                    /* skip malformed */
                  }
                }
              );
              if (cloudItems.length > 0) {
                setHistory((localPrev) => {
                  const existingCloudIds = new Set(cloudItems.map((c) => c.cloudId));
                  const localOnly = localPrev.filter(
                    (l) => !l.cloudId || !existingCloudIds.has(l.cloudId)
                  );
                  const merged = [...cloudItems, ...localOnly].slice(0, 30);
                  store(HISTORY_STORAGE_KEY, JSON.stringify(merged));
                  return merged;
                });
              }
            }
          }
        } catch {
          /* fallback to localStorage */
        }
      } else {
        tokenRef.current = null;
      }
    });
    return () => unsub();
  }, []);

  async function handleGoogleSignIn() {
    setAuthStatusText('');
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const tok = await cred.user.getIdToken();
      tokenRef.current = tok;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      setAuthStatusText(msg);
    }
  }

  async function handleGoogleSignOut() {
    setAuthStatusText('');
    try {
      await signOut(auth);
      tokenRef.current = null;
    } catch {
      /* ignore */
    }
  }

  function handleDeleteHistoryItem(item: HistoryItem) {
    setHistory((prev) => {
      const next = prev.filter((h) => h.id !== item.id);
      store(HISTORY_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    if (item.cloudId && tokenRef.current) {
      fetch(`/api/parts/${item.cloudId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenRef.current}` },
      }).catch(() => {
        /* ignore */
      });
    }
  }

  function handleReloadHistoryItem(item: HistoryItem) {
    if (busy) return;
    loadSpec(item.spec, buildingProgress(setStatusMsg, `Loading ${item.name}…`), false).then(
      (loaded) => {
        if (geomStateRef.current.box) {
          setStatusMsg({
            text: `Loaded "${loaded.name}" (${item.dimensionsText}) from History.`,
          });
        }
      },
      (err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Could not build saved part';
        setStatusMsg({ text: msg, bad: true });
      }
    );
  }

  // Helper functions for Three.js
  function cssColor(name: string): THREE.Color {
    const raw =
      getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888888';
    const c = new THREE.Color(raw);
    return c.convertSRGBToLinear();
  }

  function createLines(points: number[], col: THREE.Color, opacity: number): THREE.LineSegments {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    return new THREE.LineSegments(
      g,
      new THREE.LineBasicMaterial({
        color: col,
        transparent: opacity < 1,
        opacity,
        toneMapped: false,
      })
    );
  }

  function clearGroup(group: THREE.Group) {
    while (group.children.length) {
      const c = group.children.pop() as THREE.LineSegments | undefined;
      if (c) {
        c.geometry?.dispose();
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material?.dispose();
      }
    }
  }

  function partRadius(b: BoundingBox): number {
    const s = b.size;
    return Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]) / 2;
  }

  // Sync geometry state and update Three.js mesh & UI readouts
  function refreshGeometry(reframe: boolean) {
    const gs = geomStateRef.current;
    if (!gs.base || !gs.idx) return;
    gs.pos = scaled(gs.base, gs.scale);
    gs.box = bounds(gs.pos);
    const s = gs.box.size;

    const t = threeRef.current;
    if (t) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(gs.pos, 3));
      g.setIndex(new THREE.BufferAttribute(gs.idx, 1));
      g.computeVertexNormals();
      t.mesh.geometry.dispose();
      t.mesh.geometry = g;

      // Scale soft radial contact shadow underneath the part
      t.contactShadow.scale.set(
        Math.max(16, s[0] * 1.35),
        Math.max(16, s[1] * 1.35),
        1
      );

      const r = partRadius(gs.box);
      const sun = t.sun;
      const cam = sun.shadow.camera;
      sun.target.position.set(0, 0, s[2] / 2);
      sun.position.set(-r * 1.4, -r * 1.9, s[2] / 2 + r * 3.2);
      cam.left = -r * 1.5;
      cam.right = r * 1.5;
      cam.top = r * 1.5;
      cam.bottom = -r * 1.5;
      cam.near = r * 0.5;
      cam.far = r * 8;
      cam.updateProjectionMatrix();
      sun.shadow.normalBias = Math.max(0.05, r * 0.004);
      t.drawDims();
      if (reframe) t.frame();
      else t.requestRender();
    }

    setBox(gs.box);
    setFactor(gs.factor);
    setTurned(gs.turned);
    setDimXText(mm(s[0]));
    setDimYText(mm(s[1]));
    setDimZText(mm(s[2]));
    setVolCm3((Math.abs(volume(gs.pos, gs.idx)) / 1000).toFixed(1));
    setTriCountK(Math.round(gs.idx.length / 3000));
  }

  async function buildSpec(
    targetSpec: PartSpec,
    onProgress?: (p: number) => void
  ): Promise<{ m: MeshData; params: PartParam[] }> {
    const params = normParams(targetSpec.params);
    const resolved = resolveModel(targetSpec.model, varsOf(params));
    const m = await build(resolved, onProgress);
    return { m, params };
  }

  function applyMesh(m: MeshData, reframe: boolean) {
    const b = bounds(m.pos);
    if (!(b.size[0] > 0.05 && b.size[1] > 0.05 && b.size[2] > 0.05)) {
      throw new Error('The model came out flat');
    }
    const gs = geomStateRef.current;
    gs.orig = m.pos;
    gs.base = m.pos;
    gs.idx = m.idx;
    gs.cell = m.cell;
    gs.scale = [1, 1, 1];
    gs.factor = 1;
    gs.turned = false;
    refreshGeometry(reframe);
  }

  async function loadSpec(
    nextSpec: PartSpec,
    onProgress?: (p: number) => void,
    saveToHistory = true
  ): Promise<PartSpec> {
    if (!nextSpec || typeof nextSpec !== 'object' || !nextSpec.model) {
      throw new Error('The answer had no model in it');
    }
    const r = await buildSpec(nextSpec, onProgress);
    const updatedSpec: PartSpec = {
      ...nextSpec,
      params: r.params,
    };
    geomStateRef.current.spec = updatedSpec;
    setSpec(updatedSpec);
    applyMesh(r.m, true);
    store('cpm3.spec', JSON.stringify(updatedSpec));
    if (saveToHistory && geomStateRef.current.box) {
      recordHistoryEntry(updatedSpec, geomStateRef.current.box.size);
    }
    return updatedSpec;
  }

  // Initialize Three.js viewport once
  useEffect(() => {
    const viewEl = viewRef.current;
    if (!viewEl) return;
    const container: HTMLDivElement = viewEl;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.insertBefore(renderer.domElement, container.firstChild);

    const scene = new THREE.Scene();
    const paperCol = cssColor('--paper');
    scene.fog = new THREE.FogExp2(paperCol, 0.00038);

    const camera = new THREE.PerspectiveCamera(32, 1, 1, 6000);
    camera.up.set(0, 0, 1);

    // Studio RoomEnvironment reflection map
    let hasEnv = false;
    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      pmremGenerator.dispose();
      hasEnv = true;
    } catch {
      /* fallback to lights */
    }

    // Warm/cool 3-point studio lighting rig
    const hemi = new THREE.HemisphereLight(0xddeeff, 0x445566, hasEnv ? 0.35 : 0.75);
    hemi.position.set(0, 0, 1);

    const sun = new THREE.DirectionalLight(0xfff6e8, hasEnv ? 0.85 : 0.95);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 4;

    const rimLight = new THREE.DirectionalLight(0x90c8ff, 0.35);
    rimLight.position.set(220, 220, 180);
    scene.add(hemi, sun, sun.target, rimLight);

    // Multi-part composite 3D printer frame & PEI build plate assembly
    const printerAssembly = createCentauriPrinterGroup(BED, renderer);
    scene.add(printerAssembly);

    const bed = new THREE.Group();
    const dims = new THREE.Group();
    scene.add(bed, dims);

    // Soft radial contact shadow plane directly beneath the hero part
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      })
    );
    contactShadow.position.z = 0.04;
    scene.add(contactShadow);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(BED * 3, BED * 3),
      new THREE.ShadowMaterial({ opacity: 0.22 })
    );
    floor.position.z = 0.02;
    floor.receiveShadow = true;
    scene.add(floor);

    const mesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshPhysicalMaterial({ metalness: 0, envMapIntensity: 1 })
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const q = new THREE.Quaternion();
    const goalQ = new THREE.Quaternion();
    const target = new THREE.Vector3(0, 0, 20);
    const goalTarget = new THREE.Vector3(0, 0, 20);
    const anchors: { x?: THREE.Vector3; y?: THREE.Vector3; z?: THREE.Vector3 } = {};

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function placeCamera() {
      if (!threeRef.current) return;
      _scratchVec.set(0, 0, threeRef.current.dist).applyQuaternion(q);
      camera.position.copy(target).add(_scratchVec);
      camera.quaternion.copy(q);
      camera.up.set(0, 1, 0).applyQuaternion(q);
      camera.updateMatrixWorld();
    }

    function updateDimensionTags() {
      const w = container.clientWidth;
      const h = container.clientHeight;
      const tagMap: Record<'x' | 'y' | 'z', HTMLDivElement | null> = {
        x: tagXRef.current,
        y: tagYRef.current,
        z: tagZRef.current,
      };
      (['x', 'y', 'z'] as const).forEach((k) => {
        const a = anchors[k];
        const el = tagMap[k];
        if (!el) return;
        if (!a) {
          el.hidden = true;
          return;
        }
        _scratchVec.copy(a).project(camera);
        el.hidden = _scratchVec.z > 1 || _scratchVec.z < -1;
        el.style.left = ((_scratchVec.x + 1) / 2) * w + 'px';
        el.style.top = ((1 - _scratchVec.y) / 2) * h + 'px';
      });
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        // Smooth exponential damping for camera transitions
        if (threeRef.current) {
          const alpha = isSoftwareGl ? 1 : 1 - Math.exp(-14 * dt);
          q.slerp(goalQ, alpha);
          target.lerp(goalTarget, alpha);
          threeRef.current.dist = THREE.MathUtils.lerp(
            threeRef.current.dist,
            threeRef.current.goalDist,
            alpha
          );

          const stillMoving =
            !isSoftwareGl &&
            (1 - Math.abs(q.dot(goalQ)) > 1e-5 ||
              target.distanceToSquared(goalTarget) > 0.01 ||
              Math.abs(threeRef.current.dist - threeRef.current.goalDist) > 0.05);
          if (stillMoving) {
            renderDirty = true;
          }
        }

        placeCamera();
        renderer.render(scene, camera);
        updateDimensionTags();
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    function setView(az: number, el: number, instant = false) {
      const ce = Math.cos(el);
      _scratchVec.set(ce * Math.cos(az), ce * Math.sin(az), Math.sin(el));
      const up =
        Math.abs(el) > 1.55
          ? _scratchUp.set(-Math.cos(az), -Math.sin(az), 0)
          : Z_UP;
      M4.lookAt(_scratchVec, ORIGIN, up);
      goalQ.setFromRotationMatrix(M4);
      if (instant || isSoftwareGl) q.copy(goalQ);
    }

    function frame(instant = false) {
      if (!threeRef.current) return;
      const gs = geomStateRef.current;
      if (gs.wholeBed || !gs.box) {
        goalTarget.set(0, 0, BED * 0.32);
        threeRef.current.goalDist = BED * 3.7;
      } else {
        goalTarget.set(0, 0, gs.box.size[2] / 2);
        const aspect = Math.max(0.5, Math.min(1.4, camera.aspect));
        threeRef.current.goalDist = Math.max(
          40,
          (partRadius(gs.box) * 4.3) / Math.min(1, aspect)
        );
      }
      if (instant || isSoftwareGl) {
        target.copy(goalTarget);
        threeRef.current.dist = threeRef.current.goalDist;
      }
      requestRender();
    }

    function homeView(instant = false) {
      setView(HOME_VIEW[0], HOME_VIEW[1], instant);
      frame(instant);
    }

    function paint() {
      const gs = geomStateRef.current;
      const m = mesh.material;
      const f = FINISH[gs.finish] || FINISH.satin;
      m.color = new THREE.Color(gs.color).convertSRGBToLinear();
      m.roughness = f.roughness;
      m.clearcoat = f.clearcoat;
      m.clearcoatRoughness = f.clearcoatRoughness;
      m.needsUpdate = true;
      requestRender();
    }

    function drawBed() {
      clearGroup(bed);
      const h = BED / 2;
      const grid: number[] = [];
      const edge: number[] = [];
      const cage: number[] = [];
      for (let i = -h + 16; i < h; i += 16) {
        grid.push(i, -h, 0.05, i, h, 0.05, -h, i, 0.05, h, i, 0.05);
      }
      edge.push(
        -h, -h, 0.08, h, -h, 0.08,
        h, -h, 0.08, h, h, 0.08,
        h, h, 0.08, -h, h, 0.08,
        -h, h, 0.08, -h, -h, 0.08
      );
      const corners2D: Array<[number, number]> = [
        [-h, -h],
        [h, -h],
        [h, h],
        [-h, h],
      ];
      corners2D.forEach((c, k, a) => {
        const n = a[(k + 1) % 4];
        cage.push(c[0], c[1], 0, c[0], c[1], BED, c[0], c[1], BED, n[0], n[1], BED);
      });
      const rule = cssColor('--rule');
      const muted = cssColor('--muted');
      bed.add(
        createLines(grid, rule, 0.55),
        createLines(edge, muted, 0.9),
        createLines(cage, muted, 0.28)
      );
    }

    function drawDims() {
      const gs = geomStateRef.current;
      if (!gs.box) return;
      clearGroup(dims);
      const b = gs.box;
      const mn = b.min;
      const mx = b.max;
      const big = Math.max(b.size[0], b.size[1], b.size[2]);
      const off = Math.max(3, big * 0.09);
      const t = off * 0.35;
      const p: number[] = [];
      const y0 = mn[1] - off;
      const x1 = mx[0] + off;
      const xz = mn[0] - off;
      p.push(
        mn[0], y0, 0.1, mx[0], y0, 0.1,
        mn[0], y0 - t, 0.1, mn[0], y0 + t, 0.1,
        mx[0], y0 - t, 0.1, mx[0], y0 + t, 0.1
      );
      p.push(
        x1, mn[1], 0.1, x1, mx[1], 0.1,
        x1 - t, mn[1], 0.1, x1 + t, mn[1], 0.1,
        x1 - t, mx[1], 0.1, x1 + t, mx[1], 0.1
      );
      p.push(
        xz, mx[1], 0.1, xz, mx[1], mx[2],
        xz - t, mx[1], 0.1, xz + t, mx[1], 0.1,
        xz - t, mx[1], mx[2], xz + t, mx[1], mx[2]
      );
      dims.add(createLines(p, cssColor('--line'), 1));
      anchors.x = new THREE.Vector3(0, y0, 0.1);
      anchors.y = new THREE.Vector3(x1, (mn[1] + mx[1]) / 2, 0.1);
      anchors.z = new THREE.Vector3(xz, mx[1], mx[2] / 2);
      if (tagXRef.current) tagXRef.current.textContent = mm(b.size[0]) + ' mm';
      if (tagYRef.current) tagYRef.current.textContent = mm(b.size[1]) + ' mm';
      if (tagZRef.current) tagZRef.current.textContent = mm(b.size[2]) + ' mm';
    }

    function resize() {
      const w = container.clientWidth || 300;
      const h = container.clientHeight || 300;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      requestRender();
    }

    threeRef.current = {
      renderer,
      scene,
      camera,
      bed,
      dims,
      contactShadow,
      mesh,
      sun,
      q,
      goalQ,
      dist: 300,
      goalDist: 300,
      target,
      goalTarget,
      anchors,
      isSoftwareGl,
      requestRender,
      drawBed,
      drawDims,
      frame: () => frame(false),
      paint,
      setView,
      homeView,
      placeCamera,
      resize,
    };

    setView(HOME_VIEW[0], HOME_VIEW[1], true);
    paint();
    drawBed();
    resize();

    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch {
        /* ignore */
      }
    }

    // Pointer / Orbit / Pan / Zoom events
    const pts = new Map<number, { x: number; y: number; pan: boolean }>();
    let pinch = 0;
    let mid: { x: number; y: number } | null = null;

    function orbit(dx: number, dy: number) {
      const k = 0.008;
      _scratchYaw.setFromAxisAngle(Z_UP, -dx * k);
      _scratchRight.set(1, 0, 0).applyQuaternion(q);
      _scratchPitch.setFromAxisAngle(_scratchRight, -dy * k);
      q.premultiply(_scratchPitch).premultiply(_scratchYaw).normalize();
      goalQ.copy(q);
    }

    function pan(dx: number, dy: number) {
      if (!threeRef.current) return;
      const h = container.clientHeight || 300;
      const s = (2 * threeRef.current.dist * Math.tan((camera.fov * Math.PI) / 360)) / h;
      _scratchRight.set(1, 0, 0).applyQuaternion(q);
      _scratchUp.set(0, 1, 0).applyQuaternion(q);
      target.addScaledVector(_scratchRight, -dx * s).addScaledVector(_scratchUp, dy * s);
      goalTarget.copy(target);
    }

    function zoom(f: number) {
      if (!threeRef.current) return;
      threeRef.current.goalDist = Math.max(
        15,
        Math.min(1800, threeRef.current.goalDist * f)
      );
      threeRef.current.dist = threeRef.current.goalDist;
    }

    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onPointerDown = (e: PointerEvent) => {
      const tgt = e.target as HTMLElement | null;
      if (tgt && tgt.closest && tgt.closest('.dock-wrap')) return;
      const panning = e.button === 1 || e.button === 2 || e.shiftKey || e.ctrlKey || e.metaKey;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: panning });
      try {
        container.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      pinch = 0;
      mid = null;
      container.classList.add('dragging');
    };

    const onPointerMove = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pts.size === 1) {
        if (p.pan) pan(dx, dy);
        else orbit(dx, dy);
      } else if (pts.size === 2) {
        const a = Array.from(pts.values());
        const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        const m = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
        if (pinch && d > 0) zoom(pinch / d);
        if (mid) pan(m.x - mid.x, m.y - mid.y);
        pinch = d;
        mid = m;
      }
      requestRender();
    };

    const onPointerUp = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      pinch = 0;
      mid = null;
      if (!pts.size) container.classList.remove('dragging');
    };

    const onDblClick = (e: MouseEvent) => {
      const tgt = e.target as HTMLElement | null;
      if (tgt && tgt.closest && tgt.closest('.dock-wrap')) return;
      homeView();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(Math.exp(e.deltaY * 0.0012));
      requestRender();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key;
      let used = true;
      const step = 15;
      if (e.shiftKey && k === 'ArrowLeft') pan(step * 2, 0);
      else if (e.shiftKey && k === 'ArrowRight') pan(-step * 2, 0);
      else if (e.shiftKey && k === 'ArrowUp') pan(0, step * 2);
      else if (e.shiftKey && k === 'ArrowDown') pan(0, -step * 2);
      else if (k === 'ArrowLeft') orbit(-step, 0);
      else if (k === 'ArrowRight') orbit(step, 0);
      else if (k === 'ArrowUp') orbit(0, step);
      else if (k === 'ArrowDown') orbit(0, -step);
      else if (k === '+' || k === '=') zoom(0.87);
      else if (k === '-') zoom(1.15);
      else if (k === 'Home' || k === '0') homeView();
      else used = false;
      if (used) {
        e.preventDefault();
        requestRender();
      }
    };

    container.addEventListener('contextmenu', onContextMenu);
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', onPointerUp);
    container.addEventListener('dblclick', onDblClick);
    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('keydown', onKeyDown);

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    window.addEventListener('resize', resize);

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const recolor = () => {
      scene.fog = new THREE.FogExp2(cssColor('--paper'), 0.00038);
      drawBed();
      drawDims();
      requestRender();
    };
    mq.addEventListener('change', recolor);
    const mo = new MutationObserver(recolor);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    // Build initial part
    loadSpec(geomStateRef.current.spec, undefined, true)
      .catch(() => loadSpec(EXAMPLE_SPEC, undefined, true))
      .then(
        (builtSpec) => {
          if (builtSpec.name === EXAMPLE_SPEC.name) {
            setStatusMsg({
              text: 'A sample hook is loaded. Open Size and dimensions to edit any size and watch it rebuild.',
            });
          }
        },
        () => {
          setStatusMsg({ text: 'The starter part could not be built.', bad: true });
        }
      );

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      mo.disconnect();
      mq.removeEventListener('change', recolor);
      window.removeEventListener('resize', resize);
      container.removeEventListener('contextmenu', onContextMenu);
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointercancel', onPointerUp);
      container.removeEventListener('dblclick', onDblClick);
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('keydown', onKeyDown);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Contact sheet renderer (4 angles + optional reference photo)
  async function contactSheet(photo: File | Blob | null): Promise<Blob | null> {
    const t = threeRef.current;
    const gs = geomStateRef.current;
    if (!t || !gs.box) return null;
    const cell = 512;
    const views: Array<[string, number, number]> = [
      ['1 front left', -Math.PI / 3.2, 0.42],
      ['2 back right', Math.PI - Math.PI / 3.2, 0.42],
      ['3 top', -Math.PI / 2, 1.45],
      ['4 side', 0, 0.06],
    ];
    const cv = document.createElement('canvas');
    cv.width = photo ? cell * 3 : cell * 2;
    cv.height = cell * 2;
    const g = cv.getContext('2d');
    if (!g) return null;
    g.fillStyle = '#E4EBF0';
    g.fillRect(0, 0, cv.width, cv.height);

    const keep = {
      q: t.q.clone(),
      goalQ: t.goalQ.clone(),
      dist: t.dist,
      goalDist: t.goalDist,
      tx: t.target.clone(),
      goalTx: t.goalTarget.clone(),
      aspect: t.camera.aspect,
      pr: t.renderer.getPixelRatio(),
    };
    const x0 = photo ? cell : 0;
    t.dims.visible = false;
    t.renderer.setPixelRatio(1);
    t.renderer.setSize(cell, cell, false);
    t.camera.aspect = 1;
    t.camera.updateProjectionMatrix();
    t.target.set(0, 0, gs.box.size[2] / 2);
    t.dist = Math.max(40, partRadius(gs.box) * 4.3);
    g.font = '600 22px Arial';
    g.textBaseline = 'top';

    views.forEach((v, i) => {
      t.setView(v[1], v[2], true);
      t.placeCamera();
      t.renderer.render(t.scene, t.camera);
      const cx = x0 + (i % 2) * cell;
      const cy = Math.floor(i / 2) * cell;
      g.drawImage(t.renderer.domElement, cx, cy, cell, cell);
      g.fillStyle = '#12293B';
      g.fillText(v[0], cx + 12, cy + 10);
    });

    t.dims.visible = true;
    t.q.copy(keep.q);
    t.goalQ.copy(keep.goalQ);
    t.dist = keep.dist;
    t.goalDist = keep.goalDist;
    t.target.copy(keep.tx);
    t.goalTarget.copy(keep.goalTx);
    t.renderer.setPixelRatio(keep.pr);
    t.resize();

    const done = () =>
      new Promise<Blob | null>((res) => {
        cv.toBlob((b) => res(b), 'image/jpeg', 0.88);
      });

    if (!photo) return done();
    return new Promise<Blob | null>((res) => {
      const img = new Image();
      const url = URL.createObjectURL(photo);
      img.onload = () => {
        const s = Math.min(cell / img.width, (cell * 2) / img.height);
        const w = img.width * s;
        const h = img.height * s;
        g.drawImage(img, (cell - w) / 2, (cell * 2 - h) / 2, w, h);
        g.fillStyle = '#12293B';
        g.fillText('reference photo', 12, 10);
        URL.revokeObjectURL(url);
        done().then(res);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        done().then(res);
      };
      img.src = url;
    });
  }

  // Server API call to /api/sample
  async function callGemini(
    prompt: string,
    imageBlob?: File | Blob | null,
    enableSearch?: boolean
  ) {
    let imagePayload: { mimeType: string; data: string } | undefined;
    if (imageBlob) {
      imagePayload = await blobToBase64(imageBlob);
    }
    const response = await fetch('/api/sample', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        image: imagePayload,
        useSearch: !!enableSearch,
      }),
      signal: abortRef.current?.signal,
    });
    if (!response.ok) {
      let errData: { code?: string; error?: string } = {};
      try {
        errData = await response.json();
      } catch {
        /* ignore */
      }
      throw {
        code: errData.code || 'server_error',
        message: errData.error || `HTTP ${response.status}`,
      };
    }
    return response.json();
  }

  // Search Grounding lookup handler
  async function handleSearchSpecs() {
    const q = (searchQuery.trim() || promptText.trim()).slice(0, 300);
    if (!q || searchingSpecs) return;
    setSearchingSpecs(true);
    setSearchResult(null);
    try {
      const res = await fetch('/api/search-specs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not search specifications');
      }
      setSearchResult({
        text: data.text || '',
        sources: Array.isArray(data.sources) ? data.sources : [],
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Search lookup failed';
      setStatusMsg({ text: msg, bad: true });
    }
    setSearchingSpecs(false);
  }

  // Image Generation & Editing handler (gemini-nano-banana-2.1)
  async function handleGenerateOrEditImage(editExisting: boolean) {
    const p = imgPrompt.trim();
    if (!p || imgBusy) {
      setImgStatus({ text: 'Enter an image description or edit instruction first.', bad: true });
      return;
    }
    setImgBusy(true);
    setImgStatus({
      text: editExisting
        ? 'Editing reference image with gemini-nano-banana-2.1…'
        : 'Generating reference image with gemini-nano-banana-2.1…',
    });
    try {
      let sourceImage: { mimeType: string; data: string } | undefined;
      if (editExisting) {
        if (generatedImg) {
          sourceImage = {
            mimeType: generatedImg.mimeType,
            data: generatedImg.base64,
          };
        } else if (photoFile) {
          sourceImage = await blobToBase64(photoFile);
        }
      }

      const res = await fetch('/api/image-gen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: p,
          image: sourceImage,
          aspectRatio: imgAspectRatio,
          imageSize: imgSize,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Image generation failed');
      }
      setGeneratedImg({
        url: data.imageUrl,
        base64: data.imageBase64,
        mimeType: data.mimeType || 'image/png',
        caption: data.caption || '',
      });
      setImgStatus({
        text: 'Image ready. Click "Use as reference photo for 3D part" to model or measure from it.',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Image generation failed';
      setImgStatus({ text: msg, bad: true });
    }
    setImgBusy(false);
  }

  function handleUseGeneratedAsReference() {
    if (!generatedImg) return;
    const f = base64ToFile(
      generatedImg.base64,
      generatedImg.mimeType,
      'generated-reference.png'
    );
    setPhotoFile(f);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(URL.createObjectURL(f));
    resetAllMeasures();
    setImgStatus({ text: 'Attached as reference photo for 3D part generation.' });
  }

  function startWorkingTimer(label: string) {
    if (timerRef.current) clearInterval(timerRef.current);
    const t0 = Date.now();
    const tick = () => {
      setStatusMsg({ text: `${label} ${Math.round((Date.now() - t0) / 1000)} s` });
    };
    tick();
    timerRef.current = window.setInterval(tick, 1000);
  }

  function stopWorkingTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function buildingProgress(
    setter: React.Dispatch<React.SetStateAction<{ text: string; bad?: boolean }>>,
    label: string
  ) {
    stopWorkingTimer();
    setter({ text: label });
    return (p: number) => {
      setter({ text: `${label} ${Math.round(p * 100)}%` });
    };
  }

  function doneText(currentSpec: PartSpec, currentBox: BoundingBox, extra?: string): string {
    const s = currentBox.size;
    const est = (currentSpec.params || []).filter(
      (p) => p.critical && p.source === 'estimate'
    ).length;
    return (
      'Done. ' +
      (currentSpec.name || 'Part') +
      ', ' +
      mm(s[0]) +
      ' × ' +
      mm(s[1]) +
      ' × ' +
      mm(s[2]) +
      ' mm.' +
      (extra || '') +
      (est
        ? ' ' +
          est +
          ' critical size' +
          (est > 1 ? 's are estimates' : ' is an estimate') +
          '. Measure and correct ' +
          (est > 1 ? 'them' : 'it') +
          ' under Size and dimensions.'
        : '')
    );
  }

  function reportError(e: unknown) {
    const err = e as { code?: string; name?: string; message?: string };
    if (err?.name === 'AbortError' || err?.code === 'cancelled') {
      setStatusMsg({ text: 'Stopped.' });
      return;
    }
    if (err?.code === 'build_failed') {
      setStatusMsg({
        text:
          'The design could not be built into a solid (' +
          (err.message || 'unknown problem') +
          '). Try again or reword the description.',
        bad: true,
      });
      return;
    }
    const msg =
      (err?.code && ERR[err.code]) ||
      err?.message ||
      'Something went wrong while generating the design. Try again.';
    setStatusMsg({ text: msg, bad: true });
  }

  async function runDesign(
    prompt: string,
    inp: RequestInputs,
    label: string,
    locked?: PartParam[]
  ) {
    if (busy) return;
    abortRef.current = new AbortController();
    setBusy(true);
    let built = false;
    try {
      startWorkingTimer(label);
      const rawSpec = await callGemini(prompt, inp.photo, useSearchGrounding);
      if (rawSpec && locked) {
        rawSpec.params = mergeParams(rawSpec.params, locked);
      }
      let currentSpec: PartSpec;
      try {
        currentSpec = await loadSpec(
          rawSpec,
          buildingProgress(setStatusMsg, 'Sculpting the surface…'),
          true
        );
      } catch (e: unknown) {
        throw {
          code: 'build_failed',
          message: e instanceof Error ? e.message : 'unknown problem',
        };
      }
      built = true;
      setChangeText('');

      if (
        refinePass &&
        threeRef.current &&
        geomStateRef.current.box &&
        !abortRef.current.signal.aborted
      ) {
        await new Promise<void>((r) => requestAnimationFrame(() => r()));
        const sheet = await contactSheet(inp.photo);
        if (sheet) {
          startWorkingTimer('First pass built. Checking the renders and the measurements…');
          const keep = currentSpec.params.filter((p) => p.source !== 'estimate');
          const est = currentSpec.params.filter((p) => p.source === 'estimate');
          const better = await callGemini(
            refinePrompt(currentSpec, geomStateRef.current.box.size, inp),
            sheet,
            false
          );
          if (better) {
            better.params = mergeParams(better.params, keep.concat(est));
            if (currentSpec._sources && !better._sources) {
              better._sources = currentSpec._sources;
            }
            currentSpec = await loadSpec(
              better,
              buildingProgress(setStatusMsg, 'Sculpting the refined surface…'),
              true
            );
          }
        }
      }
      stopWorkingTimer();
      setBusy(false);
      if (geomStateRef.current.box) {
        setStatusMsg({ text: doneText(currentSpec, geomStateRef.current.box) });
      }
    } catch (e: unknown) {
      stopWorkingTimer();
      setBusy(false);
      if (built && geomStateRef.current.box) {
        const isAbort =
          (e as { name?: string; code?: string })?.name === 'AbortError' ||
          (e as { code?: string })?.code === 'cancelled';
        setStatusMsg({
          text: doneText(
            geomStateRef.current.spec,
            geomStateRef.current.box,
            isAbort
              ? ' Refining was stopped.'
              : ' The refining pass did not finish, so this is the first pass.'
          ),
        });
        return;
      }
      reportError(e);
    }
  }

  async function runPlan(inp: RequestInputs) {
    if (busy) return;
    abortRef.current = new AbortController();
    setBusy(true);
    try {
      startWorkingTimer(
        useSearchGrounding
          ? 'Searching real-world specs and working out dimensions…'
          : 'Working out the dimensions…'
      );
      const p = await callGemini(planPrompt(inp), inp.photo, useSearchGrounding);
      const params = normParams(p && p.params);
      if (!params.length) throw { code: 'invalid_json' };
      stopWorkingTimer();
      setBusy(false);
      setPendingPlan({
        inp,
        name: p.name || 'Part',
        summary: p.summary || '',
        params,
      });
      if (Array.isArray(p._sources) && p._sources.length > 0) {
        setSearchResult({
          text: `Grounded with ${p._sources.length} web reference(s) for "${p.name || 'Part'}".`,
          sources: p._sources,
        });
      }
      setStatusMsg({ text: '' });
      setTimeout(() => {
        planBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    } catch (e) {
      stopWorkingTimer();
      setBusy(false);
      reportError(e);
    }
  }

  // Handlers for camera & view controls
  function handleCameraPreset(v: string) {
    const t = threeRef.current;
    if (!t) return;
    if (v === 'home') {
      t.homeView(false);
      return;
    }
    const map: Record<string, [number, number]> = {
      front: [-Math.PI / 2, 0],
      back: [Math.PI / 2, 0],
      left: [Math.PI, 0],
      right: [0, 0],
      top: [-Math.PI / 2, Math.PI / 2],
      bottom: [-Math.PI / 2, -Math.PI / 2],
    };
    if (map[v]) {
      t.setView(map[v][0], map[v][1], false);
      t.frame();
    }
  }

  function handleToggleWholeBed() {
    const next = !wholeBed;
    setWholeBed(next);
    geomStateRef.current.wholeBed = next;
    threeRef.current?.frame();
  }

  function handleToggleZenMode() {
    setZenMode((z) => !z);
    setTimeout(() => {
      threeRef.current?.resize();
    }, 30);
  }

  function handleSelectColor(hex: string) {
    setColor(hex);
    geomStateRef.current.color = hex;
    store('cpm2.color', hex);
    threeRef.current?.paint();
  }

  function handleSelectFinish(nextFinish: string) {
    setFinish(nextFinish);
    geomStateRef.current.finish = nextFinish;
    store('cpm2.finish', nextFinish);
    threeRef.current?.paint();
  }

  function handleDimAxisChange(axis: 0 | 1 | 2, valStr: string) {
    const gs = geomStateRef.current;
    if (!gs.box) return;
    const want = Number(valStr);
    const have = gs.box.size[axis];
    if (!(want > 0) || !(have > 0)) {
      refreshGeometry(false);
      return;
    }
    const f = want / have;
    if (lockProportions) {
      gs.scale = [gs.scale[0] * f, gs.scale[1] * f, gs.scale[2] * f];
      if (gs.factor !== null) gs.factor *= f;
    } else {
      gs.scale[axis] *= f;
      gs.factor = null;
    }
    refreshGeometry(true);
  }

  function handleShrinkToFit() {
    const gs = geomStateRef.current;
    if (!gs.box) return;
    const s = gs.box.size;
    const f = 250 / Math.max(s[0], s[1], s[2]);
    gs.scale = [gs.scale[0] * f, gs.scale[1] * f, gs.scale[2] * f];
    if (gs.factor !== null) gs.factor *= f;
    refreshGeometry(true);
  }

  function handleQuarterTurn(axis: 'x' | 'y' | 'z') {
    const gs = geomStateRef.current;
    if (!gs.pos) return;
    gs.base = quarterTurn(gs.pos, axis);
    gs.scale = [1, 1, 1];
    gs.turned = true;
    refreshGeometry(true);
  }

  function handleResetTransform() {
    const gs = geomStateRef.current;
    gs.base = gs.orig;
    gs.scale = [1, 1, 1];
    gs.factor = 1;
    gs.turned = false;
    refreshGeometry(true);
  }

  function handleLiveParamEdit(paramKey: string, newVal: number) {
    if (busy) {
      setParamStatus({ text: 'Wait for the current design to finish.', bad: true });
      return false;
    }
    const gs = geomStateRef.current;
    const f = gs.factor ?? 1;
    const nextParams = gs.spec.params.map((q) => {
      const scaledMm = f !== 1 ? q.mm * f : q.mm;
      if (q.key === paramKey) {
        return { ...q, mm: newVal, source: 'user' as const };
      }
      return { ...q, mm: scaledMm };
    });
    const nextSpec: PartSpec = { ...gs.spec, params: nextParams };
    gs.spec = nextSpec;
    gs.scale = [1, 1, 1];
    gs.factor = 1;
    setSpec(nextSpec);
    setFactor(1);

    if (rebuildSeqRef.current.timer) {
      clearTimeout(rebuildSeqRef.current.timer);
    }
    rebuildSeqRef.current.timer = window.setTimeout(() => {
      const seq = ++rebuildSeqRef.current.seq;
      buildSpec(nextSpec, buildingProgress(setParamStatus, 'Rebuilding…')).then(
        (r) => {
          if (seq !== rebuildSeqRef.current.seq) return;
          const updated: PartSpec = { ...nextSpec, params: r.params };
          geomStateRef.current.spec = updated;
          setSpec(updated);
          applyMesh(r.m, false);
          store('cpm3.spec', JSON.stringify(updated));
          const s = geomStateRef.current.box?.size || [0, 0, 0];
          recordHistoryEntry(updated, s);
          setParamStatus({
            text: `Rebuilt. ${mm(s[0])} × ${mm(s[1])} × ${mm(s[2])} mm.`,
          });
        },
        (e: unknown) => {
          if (seq !== rebuildSeqRef.current.seq) return;
          const errMsg = e instanceof Error ? e.message : 'unknown problem';
          setParamStatus({
            text: `That value does not build (${errMsg}). Try another value.`,
            bad: true,
          });
        }
      );
    }, 350);
    return true;
  }

  function handleMakePart() {
    const combinedText = searchResult
      ? `${promptText.trim()}\n\nReference specs from Google Search:\n${searchResult.text}`
      : promptText.trim();
    const inp: RequestInputs = {
      text: combinedText,
      photo: photoFile,
      ref: Math.min(Number(refSizeText) || 0, 2000),
      measures,
    };
    if (!inp.text && !inp.photo) {
      setStatusMsg({ text: 'Describe the part or add a photo first.', bad: true });
      return;
    }
    store('cpm.prompt', promptText.trim());
    setPendingPlan(null);
    if (confirmPlan) {
      runPlan(inp);
    } else {
      runDesign(
        designPrompt(inp, null),
        inp,
        inp.photo
          ? 'Studying the photo and designing the part…'
          : 'Designing the part and working out dimensions…'
      );
    }
  }

  function handleBuildFromPlan() {
    if (!pendingPlan) return;
    const pd = pendingPlan;
    setPendingPlan(null);
    const locked = pd.params.map((p) => ({ ...p }));
    runDesign(
      designPrompt(pd.inp, locked),
      pd.inp,
      'Designing the part around your dimensions…',
      locked
    );
  }

  function handleApplyChange() {
    const text = changeText.trim();
    if (!text) {
      setStatusMsg({ text: 'Say what to change first.', bad: true });
      return;
    }
    runDesign(
      changePrompt(geomStateRef.current.spec, text),
      { text, photo: null, ref: 0, measures: null },
      'Reworking the part…'
    );
  }

  // Photo upload & Measure modal handlers
  function resetAllMeasures() {
    mStateRef.current.ref = [];
    mStateRef.current.items = [];
    mStateRef.current.mode = 'ref';
    mStateRef.current.activeIdx = null;
    mStateRef.current.img = null;
    setRefPts([]);
    setMeasureItems([]);
    setMeasureMode('ref');
    setMeasures(null);
  }

  function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setPhotoFile(f);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    const url = URL.createObjectURL(f);
    setPhotoUrl(url);
    resetAllMeasures();
  }

  function handlePhotoClear() {
    setPhotoFile(null);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);
    if (photoInputRef.current) photoInputRef.current.value = '';
    resetAllMeasures();
  }

  // Measure modal helpers
  function getRefMm(tIdx = mStateRef.current.refTypeIdx, cVal = mStateRef.current.refCustomVal) {
    const r = REFS[tIdx] || REFS[0];
    return r[1] || Number(cVal) || 0;
  }

  function getRefLabel(tIdx = mStateRef.current.refTypeIdx) {
    const r = REFS[tIdx] || REFS[0];
    return r[1] ? r[0] : 'reference object';
  }

  function ptDist(a: MeasurePoint, b: MeasurePoint) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function getPxPerMm() {
    const ms = mStateRef.current;
    const rmm = getRefMm();
    return ms.ref.length === 2 && rmm > 0 ? ptDist(ms.ref[0], ms.ref[1]) / rmm : 0;
  }

  function getItemMm(it: MeasureLine) {
    const k = getPxPerMm();
    return it.pts.length === 2 && k ? ptDist(it.pts[0], it.pts[1]) / k : 0;
  }

  function drawMeasureCanvas() {
    const ms = mStateRef.current;
    const mc = mcanvasRef.current;
    if (!ms.img || !mc) return;
    const mctx = mc.getContext('2d');
    if (!mctx) return;

    const s = ms.s;
    const W = ms.img.naturalWidth * s;
    const H = ms.img.naturalHeight * s;
    mctx.clearRect(0, 0, W, H);
    mctx.drawImage(ms.img, 0, 0, W, H);

    function seg(a: MeasurePoint, b: MeasurePoint | undefined, col: string, text: string) {
      if (!mctx) return;
      const ax = a.x * s;
      const ay = a.y * s;
      if (b) {
        const bx = b.x * s;
        const by = b.y * s;
        mctx.lineCap = 'round';
        mctx.strokeStyle = '#ffffff';
        mctx.lineWidth = 5;
        mctx.beginPath();
        mctx.moveTo(ax, ay);
        mctx.lineTo(bx, by);
        mctx.stroke();
        mctx.strokeStyle = col;
        mctx.lineWidth = 2.5;
        mctx.beginPath();
        mctx.moveTo(ax, ay);
        mctx.lineTo(bx, by);
        mctx.stroke();
        if (text) {
          mctx.font = '600 13px Barlow, Arial, sans-serif';
          const w = mctx.measureText(text).width + 10;
          const mx = (ax + bx) / 2;
          const my = (ay + by) / 2;
          mctx.fillStyle = 'rgba(255,255,255,0.92)';
          mctx.fillRect(mx - w / 2, my - 20, w, 18);
          mctx.fillStyle = '#12293B';
          mctx.textAlign = 'center';
          mctx.textBaseline = 'middle';
          mctx.fillText(text, mx, my - 11);
        }
      }
      [a, b].forEach((p) => {
        if (!p) return;
        mctx.fillStyle = col;
        mctx.strokeStyle = '#ffffff';
        mctx.lineWidth = 2;
        mctx.beginPath();
        mctx.arc(p.x * s, p.y * s, 6, 0, Math.PI * 2);
        mctx.fill();
        mctx.stroke();
      });
    }

    if (ms.ref.length) {
      seg(
        ms.ref[0],
        ms.ref[1],
        '#2A6B9C',
        ms.ref.length === 2 ? 'Reference ' + num2(getRefMm()) + ' mm' : ''
      );
    }
    ms.items.forEach((it) => {
      if (!it.pts.length) return;
      const v = getItemMm(it);
      seg(
        it.pts[0],
        it.pts[1],
        '#C47F00',
        it.pts.length === 2 ? it.label + ': ' + (v ? mm(v) + ' mm' : '?') : ''
      );
    });

    const p = ms.drag ? ms.drag.p : null;
    if (p) {
      const R = 58;
      const zoomBy = 3;
      const cx = p.x * s;
      const lx = cx < W / 2 ? W - R - 8 : R + 8;
      const ly = R + 8;
      mctx.save();
      mctx.beginPath();
      mctx.arc(lx, ly, R, 0, Math.PI * 2);
      mctx.clip();
      const src = R / (s * zoomBy);
      mctx.drawImage(ms.img, p.x - src, p.y - src, src * 2, src * 2, lx - R, ly - R, R * 2, R * 2);
      mctx.strokeStyle = '#E4553A';
      mctx.lineWidth = 1;
      mctx.beginPath();
      mctx.moveTo(lx - 10, ly);
      mctx.lineTo(lx + 10, ly);
      mctx.moveTo(lx, ly - 10);
      mctx.lineTo(lx, ly + 10);
      mctx.stroke();
      mctx.restore();
      mctx.strokeStyle = '#ffffff';
      mctx.lineWidth = 2;
      mctx.beginPath();
      mctx.arc(lx, ly, R, 0, Math.PI * 2);
      mctx.stroke();
    }
  }

  function layoutMeasureCanvas() {
    const ms = mStateRef.current;
    const wrap = mwrapRef.current;
    const mc = mcanvasRef.current;
    if (!ms.img || !wrap || !mc) return;
    const mctx = mc.getContext('2d');
    if (!mctx) return;
    const W = wrap.clientWidth || 300;
    const H = Math.max(220, window.innerHeight * 0.52);
    const iw = ms.img.naturalWidth;
    const ih = ms.img.naturalHeight;
    ms.s = Math.min(W / iw, H / ih);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    mc.style.width = Math.round(iw * ms.s) + 'px';
    mc.style.height = Math.round(ih * ms.s) + 'px';
    mc.width = Math.round(iw * ms.s * dpr);
    mc.height = Math.round(ih * ms.s * dpr);
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMeasureCanvas();
  }

  function openMeasureModal() {
    if (!photoUrl) return;
    setMeasureModalOpen(true);
    document.body.classList.add('modal-open');
    setTimeout(() => {
      const ms = mStateRef.current;
      if (ms.img) {
        layoutMeasureCanvas();
        return;
      }
      const img = new Image();
      img.onload = () => {
        ms.img = img;
        layoutMeasureCanvas();
      };
      img.src = photoUrl;
    }, 20);
  }

  function closeMeasureModal() {
    setMeasureModalOpen(false);
    document.body.classList.remove('modal-open');
    const ms = mStateRef.current;
    const valid = ms.items.filter((it) => it.pts.length === 2 && getItemMm(it) > 0);
    if (valid.length) {
      setMeasures({
        refLabel: getRefLabel(),
        refMm: getRefMm(),
        items: valid.map((it) => ({ label: it.label, mm: getItemMm(it) })),
      });
    } else {
      setMeasures(null);
    }
  }

  function syncMeasureReactState() {
    const ms = mStateRef.current;
    setRefPts([...ms.ref]);
    setMeasureItems(ms.items.map((it) => ({ label: it.label, pts: [...it.pts] })));
    setMeasureMode(ms.mode);
  }

  function handleMeasurePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const ms = mStateRef.current;
    const mc = mcanvasRef.current;
    if (!ms.img || !mc) return;
    e.preventDefault();
    const r = mc.getBoundingClientRect();
    const pt: MeasurePoint = {
      x: Math.max(0, Math.min(ms.img.naturalWidth, (e.clientX - r.left) / ms.s)),
      y: Math.max(0, Math.min(ms.img.naturalHeight, (e.clientY - r.top) / ms.s)),
    };
    let best: MeasurePoint | null = null;
    let bd = 18 / ms.s;
    const allPts: MeasurePoint[] = [...ms.ref];
    ms.items.forEach((it) => allPts.push(...it.pts));
    allPts.forEach((p) => {
      const d = ptDist(p, pt);
      if (d < bd) {
        bd = d;
        best = p;
      }
    });
    if (!best) {
      if (ms.mode === 'ref' && ms.ref.length < 2 && getRefMm() > 0) {
        best = { x: pt.x, y: pt.y };
        ms.ref.push(best);
      } else if (
        ms.mode === 'measure' &&
        ms.activeIdx !== null &&
        ms.items[ms.activeIdx] &&
        ms.items[ms.activeIdx].pts.length < 2
      ) {
        best = { x: pt.x, y: pt.y };
        ms.items[ms.activeIdx].pts.push(best);
      }
    }
    if (best) {
      ms.drag = { p: best, dx: best.x - pt.x, dy: best.y - pt.y };
      try {
        mc.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      drawMeasureCanvas();
    }
  }

  function handleMeasurePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const ms = mStateRef.current;
    const mc = mcanvasRef.current;
    if (!ms.drag || !ms.img || !mc) return;
    const r = mc.getBoundingClientRect();
    const x = Math.max(0, Math.min(ms.img.naturalWidth, (e.clientX - r.left) / ms.s));
    const y = Math.max(0, Math.min(ms.img.naturalHeight, (e.clientY - r.top) / ms.s));
    ms.drag.p.x = x + ms.drag.dx;
    ms.drag.p.y = y + ms.drag.dy;
    drawMeasureCanvas();
  }

  function handleMeasurePointerUp() {
    const ms = mStateRef.current;
    if (!ms.drag) return;
    ms.drag = null;
    if (ms.mode === 'ref' && ms.ref.length === 2) ms.mode = 'idle';
    if (
      ms.mode === 'measure' &&
      ms.activeIdx !== null &&
      ms.items[ms.activeIdx] &&
      ms.items[ms.activeIdx].pts.length === 2
    ) {
      ms.mode = 'idle';
      ms.activeIdx = null;
    }
    syncMeasureReactState();
    drawMeasureCanvas();
  }

  // Export print files (.zip with .stl, .3mf, -dimensions.txt)
  function buildDimensionSheetText(): string {
    const gs = geomStateRef.current;
    const sp = gs.spec;
    const s = gs.box ? gs.box.size : [0, 0, 0];
    const out: string[] = [];
    out.push((sp.name || 'Part') + '', '');
    if (sp.summary) out.push(sp.summary, '');
    out.push(
      'Overall size: ' +
        mm(s[0]) +
        ' x ' +
        mm(s[1]) +
        ' x ' +
        mm(s[2]) +
        ' mm (X width, Y depth, Z height)'
    );
    if (gs.pos && gs.idx) {
      out.push(
        'Solid volume: ' + (Math.abs(volume(gs.pos, gs.idx)) / 1000).toFixed(1) + ' cm3'
      );
      out.push(
        'Mesh: ' +
          gs.idx.length / 3 +
          ' triangles, surface sampled every ' +
          gs.cell.toFixed(2) +
          ' mm'
      );
    }
    out.push('Units in both model files: millimetres', '');
    if (gs.factor !== null && Array.isArray(sp.params) && sp.params.length) {
      out.push('Dimensions (source in brackets)');
      sp.params.forEach((p) => {
        out.push(
          '  ' +
            p.label +
            ': ' +
            num2(p.mm * (gs.factor ?? 1)) +
            ' mm [' +
            SOURCES[p.source] +
            (p.critical ? ', critical' : '') +
            ']'
        );
        if (p.source === 'estimate' && p.note) out.push('      Measure: ' + p.note);
      });
      out.push('');
    }
    if (Array.isArray(sp.assumptions) && sp.assumptions.length) {
      out.push('Assumptions');
      sp.assumptions.forEach((a) => out.push('  - ' + a));
      out.push('');
    }
    if (sp.print_notes) out.push('Printing: ' + sp.print_notes, '');
    out.push('Printer: Elegoo Centauri Carbon, build space 256 x 256 x 256 mm.');
    out.push(
      'To print: open the .stl or .3mf in ElegooSlicer, choose the Centauri Carbon profile, slice, then send the result to the printer.'
    );
    out.push(
      'Before a long print, check any size marked Estimate, or print a thin test slice of the fitting area first.'
    );
    return out.join('\r\n') + '\r\n';
  }

  async function handleDownloadFiles() {
    const gs = geomStateRef.current;
    if (!gs.pos || !gs.idx || saving) return;
    const name = slug(gs.spec?.name);
    setSaving(true);
    setSaveStatus({ text: 'Packing the files…' });
    await new Promise((r) => setTimeout(r, 30));
    try {
      const zipBytes = await zip([
        { name: name + '.stl', data: stl(gs.pos, gs.idx, name) },
        { name: name + '.3mf', data: await threeMF(gs.pos, gs.idx, name) },
        { name: name + '-dimensions.txt', data: utf8(buildDimensionSheetText()) },
      ]);
      const blob = new Blob([zipBytes as unknown as BlobPart], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name + '-centauri.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setSaveStatus({
        text: `Downloaded ${name}-centauri.zip (${(zipBytes.length / 1048576).toFixed(1)} MB). Unzip it, then open the STL or 3MF in ElegooSlicer.`,
      });
    } catch {
      setSaveStatus({ text: 'The files could not be packed. Try again.', bad: true });
    }
    setSaving(false);
  }

  // Computed readouts
  const sizeX = box ? box.size[0] : 0;
  const sizeY = box ? box.size[1] : 0;
  const sizeZ = box ? box.size[2] : 0;
  const isOverBed = sizeX > BED || sizeY > BED || sizeZ > BED;
  const criticalEstCount = (spec.params || []).filter(
    (p) => p.critical && p.source === 'estimate'
  ).length;
  const notesList = [
    ...(Array.isArray(spec.assumptions) ? spec.assumptions.slice(0, 6).map(String) : []),
    ...(spec.print_notes ? [String(spec.print_notes)] : []),
  ];

  const planEstCount = pendingPlan
    ? pendingPlan.params.filter((p) => p.critical && p.source === 'estimate').length
    : 0;

  // Measure modal help text
  const currentRefMm = getRefMm(refTypeIdx, refCustomVal);
  const currentPxPerMm =
    refPts.length === 2 && currentRefMm > 0
      ? ptDist(refPts[0], refPts[1]) / currentRefMm
      : 0;

  let measureHelpText = '';
  if (measureMode === 'ref') {
    if (!currentRefMm) {
      measureHelpText =
        'Type the real length of your reference first, then tap both ends of it.';
    } else if (refPts.length) {
      measureHelpText = 'Now tap the other end of the reference.';
    } else {
      measureHelpText =
        'Tap both ends of the reference. It should lie flat, face the camera and sit level with the part you will measure.';
    }
  } else if (measureMode === 'measure') {
    const active =
      mStateRef.current.activeIdx !== null
        ? measureItems[mStateRef.current.activeIdx]
        : null;
    measureHelpText =
      active && active.pts.length
        ? 'Tap the other end.'
        : 'Tap both ends of the feature to measure. Drag any point to adjust it.';
  } else {
    measureHelpText =
      'Scale is set. Add measurements for the sizes that matter, such as hole spacing, width or thickness. Drag any point to adjust it.';
  }

  return (
    <>
      <div className={`app ${zenMode ? 'zen-mode' : ''}`}>
        <div className="stage">
          <div
            className="view"
            ref={viewRef}
            tabIndex={0}
            role="img"
            aria-label="3D view of the part on the printer bed. Drag to turn in any direction, right-drag, shift-drag or two fingers to move, scroll or pinch to zoom, double-click to reset. Arrow keys turn, shift and arrow keys move, Home resets."
          >
            <div className="tag" ref={tagXRef} />
            <div className="tag" ref={tagYRef} />
            <div className="tag" ref={tagZRef} />

            {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
            <div
              className="dock-wrap"
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="dock-toggle"
                onClick={() => setDockCollapsed((c) => !c)}
              >
                {dockCollapsed ? '▴ Show Controls' : '▾ Hide Controls'}
              </button>
              <div
                className={`viewbar ${dockCollapsed ? 'collapsed' : ''}`}
                role="group"
                aria-label="Camera views"
              >
                <button
                  type="button"
                  className="quiet"
                  onClick={() => handleCameraPreset('home')}
                >
                  3D
                </button>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => handleCameraPreset('front')}
                >
                  Front
                </button>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => handleCameraPreset('back')}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => handleCameraPreset('left')}
                >
                  Left
                </button>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => handleCameraPreset('right')}
                >
                  Right
                </button>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => handleCameraPreset('top')}
                >
                  Top
                </button>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => handleCameraPreset('bottom')}
                >
                  Bottom
                </button>
                <span className="hint">
                  Drag to turn. Right-drag or two fingers to move. Double-click to reset.
                </span>
              </div>
            </div>
          </div>

          <div className="titlebar">
            <div>
              <h1>Centauri Part Maker</h1>
              <div className="sub">{spec.name || 'Part'}</div>
            </div>
            <div className="titlebar-actions">
              <button
                className="quiet"
                type="button"
                aria-pressed={zenMode}
                onClick={handleToggleZenMode}
              >
                {zenMode ? 'Show sidebar' : 'Full-bleed 3D'}
              </button>
              <button
                className="quiet"
                type="button"
                aria-pressed={wholeBed}
                onClick={handleToggleWholeBed}
              >
                {wholeBed ? 'Zoom to part' : 'Show whole bed'}
              </button>
            </div>
          </div>

          <div className="readout">
            <span className="num size">
              {box ? `${mm(sizeX)} × ${mm(sizeY)} × ${mm(sizeZ)} mm` : '–'}
            </span>
            {box && (
              <span className={`fit ${isOverBed ? 'bad' : 'ok'}`}>
                {isOverBed
                  ? 'Too big for the 256 mm build space'
                  : 'Fits the Centauri'}
              </span>
            )}
            {box && (
              <span className="muted small">
                {volCm3} cm³ solid, {triCountK}k triangles
              </span>
            )}
            <span className="look">
              <span className="swatches" role="group" aria-label="Filament colour">
                {FILAMENTS.map(([label, hex]) => (
                  <button
                    key={hex}
                    type="button"
                    className="swatch"
                    style={{ background: hex }}
                    aria-label={`${label} filament`}
                    title={label}
                    aria-pressed={color === hex}
                    onClick={() => handleSelectColor(hex)}
                  />
                ))}
              </span>
              <select
                aria-label="Surface finish"
                value={finish}
                onChange={(e) => handleSelectFinish(e.target.value)}
              >
                <option value="matte">Matte</option>
                <option value="satin">Satin</option>
                <option value="gloss">Gloss</option>
              </select>
            </span>
          </div>
        </div>

        <div className="panel">
          {/* 1. Change this part */}
          <section className="edit">
            <h2>Change this part</h2>
            <div className="field">
              <label htmlFor="change" className="vh">
                What to change
              </label>
              <textarea
                id="change"
                style={{ minHeight: 64 }}
                placeholder="Make the holes fit M5 screws and round the corners"
                value={changeText}
                onChange={(e) => setChangeText(e.target.value)}
              />
            </div>
            <div className="actions">
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={handleApplyChange}
              >
                Apply the change
              </button>
              {busy && (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                >
                  Stop
                </button>
              )}
            </div>
            <div
              className={`status ${statusMsg.bad ? 'bad' : ''}`}
              role="status"
              aria-live="polite"
            >
              {statusMsg.text}
            </div>
          </section>

          {/* 2. Describe a new part + Google Search Grounding */}
          <section>
            <h2>Describe a new part</h2>
            <div className="field">
              <label htmlFor="prompt">What do you need printed?</label>
              <textarea
                id="prompt"
                placeholder="A phone stand shaped like a whale tail, holds the phone at 60 degrees"
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
              />
            </div>

            {/* Google Search Grounding Spec Lookup */}
            <div className="field">
              <label htmlFor="searchSpecs">
                Look up real-world product dimensions with Google Search
              </label>
              <div className="row">
                <div className="grow">
                  <input
                    type="text"
                    id="searchSpecs"
                    placeholder="e.g. GoPro Hero 12 mount fingers, Makita 18V battery rail, iPhone 16 Pro"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSearchSpecs();
                      }
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="quiet"
                  disabled={searchingSpecs || (!searchQuery.trim() && !promptText.trim())}
                  onClick={handleSearchSpecs}
                >
                  {searchingSpecs ? 'Searching…' : 'Search specs'}
                </button>
              </div>
              {searchResult && (
                <div className="grounding-box">
                  <div style={{ whiteSpace: 'pre-wrap' }}>{searchResult.text}</div>
                  {searchResult.sources.length > 0 && (
                    <div className="grounding-links">
                      {searchResult.sources.map((src, idx) => (
                        <a
                          key={idx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {src.title}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <div className="photo">
                {photoUrl && <img src={photoUrl} alt="Reference preview" />}
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                >
                  {photoFile ? 'Change photo' : 'Add a photo'}
                </button>
                {photoFile && (
                  <button
                    type="button"
                    className="quiet"
                    onClick={handlePhotoClear}
                  >
                    Remove photo
                  </button>
                )}
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handlePhotoSelected}
                />
                {photoFile && (
                  <button
                    type="button"
                    className="quiet"
                    onClick={openMeasureModal}
                  >
                    Measure on the photo
                  </button>
                )}
              </div>
              {measures && (
                <p className="small muted">
                  From the photo:{' '}
                  {measures.items
                    .map((m) => `${m.label} ${mm(m.mm)} mm`)
                    .join(', ')}
                  .
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="refSize">Longest side, if you know it</label>
              <div className="unit">
                <input
                  type="number"
                  id="refSize"
                  inputMode="decimal"
                  min="1"
                  max="256"
                  step="0.1"
                  placeholder="Leave blank to calculate automatically"
                  value={refSizeText}
                  onChange={(e) => setRefSizeText(e.target.value)}
                />
              </div>
            </div>

            <label className="check">
              <input
                type="checkbox"
                checked={confirmPlan}
                onChange={(e) => setConfirmPlan(e.target.checked)}
              />{' '}
              Show me the dimensions to confirm before building
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={refinePass}
                onChange={(e) => setRefinePass(e.target.checked)}
              />{' '}
              Check the renders and refine once. Slower, better.
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={useSearchGrounding}
                onChange={(e) => setUseSearchGrounding(e.target.checked)}
              />{' '}
              Ground dimensions with live Google Search data
            </label>

            <div className="actions">
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={handleMakePart}
              >
                Make the part
              </button>
            </div>

            {pendingPlan && (
              <div className="plan" ref={planBoxRef}>
                <h3>{pendingPlan.name}</h3>
                <p className="small muted">{pendingPlan.summary}</p>
                <p className="small">
                  {planEstCount
                    ? `${planEstCount} critical size${
                        planEstCount > 1 ? 's are estimates' : ' is an estimate'
                      }, highlighted below. The part is only as accurate as these numbers, so measure ${
                        planEstCount > 1 ? 'them' : 'it'
                      } if you can.`
                    : 'Every critical size comes from you, your photo or a published standard.'}
                </p>
                <div className="params">
                  {pendingPlan.params.map((p, idx) => (
                    <ParamRow
                      key={p.key}
                      idPrefix={`plan_${idx}`}
                      param={p}
                      factor={1}
                      showCheck={false}
                      boxSize={box ? box.size : [0, 0, 0]}
                      onEdit={(val) => {
                        const updated = pendingPlan.params.map((item) =>
                          item.key === p.key
                            ? { ...item, mm: val, source: 'user' as const }
                            : item
                        );
                        setPendingPlan({ ...pendingPlan, params: updated });
                        return true;
                      }}
                    />
                  ))}
                </div>
                <div className="actions">
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={handleBuildFromPlan}
                  >
                    Build with these dimensions
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingPlan(null);
                      setStatusMsg({ text: '' });
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* 3. Create & Edit Reference Images (gemini-nano-banana-2.1) */}
          <section>
            <details className="fold">
              <summary>
                <span className="ftitle">Reference Image Studio</span>
                <span className="fmeta">Create or edit images</span>
              </summary>
              <p className="small muted">
                Generate a concept image or edit an existing photo using{' '}
                <code>gemini-nano-banana-2.1</code>, then use it as a reference photo
                to model or measure your 3D part.
              </p>
              <div className="field">
                <label htmlFor="imgPrompt">Image prompt or edit instructions</label>
                <textarea
                  id="imgPrompt"
                  style={{ minHeight: 64 }}
                  placeholder="Orthographic industrial product photo of an ergonomic wall-mounted headphone cradle with cable clip"
                  value={imgPrompt}
                  onChange={(e) => setImgPrompt(e.target.value)}
                />
              </div>
              <div className="row" style={{ marginBottom: 10 }}>
                <div className="grow">
                  <label htmlFor="imgAspect">Aspect ratio</label>
                  <select
                    id="imgAspect"
                    style={{ width: '100%' }}
                    value={imgAspectRatio}
                    onChange={(e) => setImgAspectRatio(e.target.value)}
                  >
                    <option value="1:1">1:1 Square</option>
                    <option value="4:3">4:3 Standard</option>
                    <option value="3:4">3:4 Portrait</option>
                    <option value="16:9">16:9 Wide</option>
                    <option value="9:16">9:16 Vertical</option>
                  </select>
                </div>
                <div className="grow">
                  <label htmlFor="imgRes">Resolution</label>
                  <select
                    id="imgRes"
                    style={{ width: '100%' }}
                    value={imgSize}
                    onChange={(e) => setImgSize(e.target.value)}
                  >
                    <option value="1K">1K</option>
                    <option value="2K">2K</option>
                    <option value="4K">4K</option>
                  </select>
                </div>
              </div>
              <div className="actions">
                <button
                  type="button"
                  className="primary"
                  disabled={imgBusy}
                  onClick={() => handleGenerateOrEditImage(false)}
                >
                  {imgBusy ? 'Generating…' : 'Create image'}
                </button>
                {(generatedImg || photoFile) && (
                  <button
                    type="button"
                    disabled={imgBusy}
                    onClick={() => handleGenerateOrEditImage(true)}
                  >
                    Edit current image
                  </button>
                )}
              </div>
              {imgStatus.text && (
                <div className={`status small ${imgStatus.bad ? 'bad' : ''}`}>
                  {imgStatus.text}
                </div>
              )}
              {generatedImg && (
                <div className="studio-preview">
                  <img src={generatedImg.url} alt="Generated concept" />
                  <div className="actions">
                    <button
                      type="button"
                      className="quiet"
                      onClick={handleUseGeneratedAsReference}
                    >
                      Use as reference photo for 3D part
                    </button>
                  </div>
                </div>
              )}
            </details>
          </section>

          {/* 4. Size and dimensions */}
          <section>
            <details className="fold" open>
              <summary>
                <span className="ftitle">Size and dimensions</span>
                <span className={`fmeta ${criticalEstCount ? 'bad' : ''}`}>
                  {spec.params.length} dimension
                  {spec.params.length === 1 ? '' : 's'}
                  {criticalEstCount
                    ? `, ${criticalEstCount} critical estimate${
                        criticalEstCount > 1 ? 's' : ''
                      } to measure`
                    : ''}
                </span>
              </summary>
              <p className="muted small">{spec.summary || ''}</p>
              {spec._sources && spec._sources.length > 0 && (
                <div className="grounding-box" style={{ marginBottom: 12 }}>
                  <span className="small muted">Google Search references:</span>
                  <div className="grounding-links">
                    {spec._sources.map((s, idx) => (
                      <a
                        key={idx}
                        href={s.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {s.title}
                      </a>
                    ))}
                  </div>
                </div>
              )}
              <div className="row">
                <div className="grow">
                  <label htmlFor="dimX">Width (X)</label>
                  <div className="unit">
                    <input
                      type="number"
                      id="dimX"
                      inputMode="decimal"
                      min="0.1"
                      step="0.1"
                      value={dimXText}
                      onChange={(e) => setDimXText(e.target.value)}
                      onBlur={(e) => handleDimAxisChange(0, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleDimAxisChange(0, (e.target as HTMLInputElement).value);
                        }
                      }}
                    />
                  </div>
                </div>
                <div className="grow">
                  <label htmlFor="dimY">Depth (Y)</label>
                  <div className="unit">
                    <input
                      type="number"
                      id="dimY"
                      inputMode="decimal"
                      min="0.1"
                      step="0.1"
                      value={dimYText}
                      onChange={(e) => setDimYText(e.target.value)}
                      onBlur={(e) => handleDimAxisChange(1, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleDimAxisChange(1, (e.target as HTMLInputElement).value);
                        }
                      }}
                    />
                  </div>
                </div>
                <div className="grow">
                  <label htmlFor="dimZ">Height (Z)</label>
                  <div className="unit">
                    <input
                      type="number"
                      id="dimZ"
                      inputMode="decimal"
                      min="0.1"
                      step="0.1"
                      value={dimZText}
                      onChange={(e) => setDimZText(e.target.value)}
                      onBlur={(e) => handleDimAxisChange(2, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleDimAxisChange(2, (e.target as HTMLInputElement).value);
                        }
                      }}
                    />
                  </div>
                </div>
              </div>

              <label className="check" style={{ marginTop: 10 }}>
                <input
                  type="checkbox"
                  checked={lockProportions}
                  onChange={(e) => setLockProportions(e.target.checked)}
                />{' '}
                Keep proportions
              </label>

              {isOverBed && (
                <div className="warn">
                  <p>
                    The Centauri prints up to 256 × 256 × 256 mm. This part is{' '}
                    {mm(Math.max(sizeX, sizeY, sizeZ))} mm on its longest side.
                  </p>
                  <button type="button" onClick={handleShrinkToFit}>
                    Shrink to fit the printer
                  </button>
                </div>
              )}

              <div className="actions">
                <button
                  type="button"
                  className="quiet"
                  onClick={() => handleQuarterTurn('x')}
                >
                  Tip forward 90°
                </button>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => handleQuarterTurn('y')}
                >
                  Tip sideways 90°
                </button>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => handleQuarterTurn('z')}
                >
                  Spin 90°
                </button>
                <button
                  type="button"
                  className="quiet"
                  onClick={handleResetTransform}
                >
                  Reset size and position
                </button>
              </div>

              <h3 className="sub3">Dimensions</h3>
              {factor !== null && spec.params.length > 0 && (
                <p className="small muted">
                  Type a measured value and the part rebuilds to match. Highlighted
                  rows are critical sizes that are still estimates.
                </p>
              )}
              <div className="params">
                {factor === null ? (
                  <p className="pnote">
                    You stretched the part, so its feature sizes no longer match the
                    list. Reset the size to edit dimensions again.
                  </p>
                ) : (
                  spec.params.map((p, idx) => (
                    <ParamRow
                      key={p.key}
                      idPrefix={`live_${idx}`}
                      param={p}
                      factor={factor}
                      showCheck={!turned && !!box}
                      boxSize={box ? box.size : [0, 0, 0]}
                      onEdit={(val) => handleLiveParamEdit(p.key, val)}
                    />
                  ))
                )}
              </div>
              <div
                className={`status small ${paramStatus.bad ? 'bad' : ''}`}
                role="status"
                aria-live="polite"
              >
                {paramStatus.text}
              </div>
              <ul className="notes small muted">
                {notesList.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </details>
          </section>

          {/* 5. History Section (localStorage + Cloud SQL Sync via Google Sign-In) */}
          <section>
            <details className="fold" open>
              <summary>
                <span className="ftitle">History</span>
                <span className="fmeta">
                  {history.length} saved design{history.length === 1 ? '' : 's'}
                </span>
              </summary>
              <p className="small muted">
                Recently generated part specifications are automatically stored in
                your browser and can be reloaded with one click. Sign in with Google
                to sync your designs across devices.
              </p>

              <div className="history-bar">
                {user ? (
                  <>
                    <span className="small">
                      Signed in as <strong>{user.displayName || user.email}</strong>
                    </span>
                    <button
                      type="button"
                      className="quiet"
                      onClick={handleGoogleSignOut}
                    >
                      Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <span className="small muted">
                      Local history active. Sign in to back up parts.
                    </span>
                    <button
                      type="button"
                      className="quiet"
                      onClick={handleGoogleSignIn}
                    >
                      Sign in with Google
                    </button>
                  </>
                )}
              </div>
              {authStatusText && (
                <p className="small muted">{authStatusText}</p>
              )}

              {history.length === 0 ? (
                <p className="small muted">No parts in history yet.</p>
              ) : (
                <ul className="history-list">
                  {history.map((item) => {
                    const isCurrent = item.name === spec.name;
                    return (
                      <li
                        key={item.id}
                        className={`history-item ${isCurrent ? 'active' : ''}`}
                      >
                        <div className="history-head">
                          <span className="history-title">{item.name}</span>
                          <span className="history-dims">{item.dimensionsText}</span>
                        </div>
                        {item.summary && (
                          <p className="small muted" style={{ margin: '2px 0 4px' }}>
                            {item.summary}
                          </p>
                        )}
                        <div className="actions" style={{ marginTop: 4 }}>
                          <button
                            type="button"
                            className="quiet"
                            disabled={busy}
                            onClick={() => handleReloadHistoryItem(item)}
                          >
                            Reload design
                          </button>
                          <button
                            type="button"
                            className="quiet"
                            onClick={() => handleDeleteHistoryItem(item)}
                          >
                            Remove
                          </button>
                          <span
                            className="small muted"
                            style={{ marginLeft: 'auto', alignSelf: 'center' }}
                          >
                            {item.savedAt}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </details>
          </section>

          {/* 6. Get the files */}
          <section>
            <h2>Get the files</h2>
            <p className="small muted">
              One zip with an STL, a 3MF and a dimension sheet, all in millimetres.
              Open the STL or 3MF in ElegooSlicer, slice it, then send it to the
              Centauri.
            </p>
            <button
              type="button"
              className="primary"
              disabled={!box || saving}
              onClick={handleDownloadFiles}
            >
              Download print files
            </button>
            <div
              className={`status ${saveStatus.bad ? 'bad' : ''}`}
              role="status"
              aria-live="polite"
            >
              {saveStatus.text}
            </div>
          </section>
        </div>
      </div>

      {measureModalOpen && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="measureTitle"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              closeMeasureModal();
            }
          }}
        >
          <div className="msheet">
            <div className="mhead">
              <h2 id="measureTitle">Measure on the photo</h2>
              <button
                type="button"
                className="primary"
                onClick={closeMeasureModal}
              >
                Done
              </button>
            </div>
            <div className="row">
              <div className="grow">
                <label htmlFor="refType">
                  Something in the photo with a known size
                </label>
                <select
                  id="refType"
                  value={refTypeIdx}
                  onChange={(e) => {
                    const idx = Number(e.target.value) || 0;
                    setRefTypeIdx(idx);
                    mStateRef.current.refTypeIdx = idx;
                    syncMeasureReactState();
                    drawMeasureCanvas();
                  }}
                >
                  {REFS.map((r, i) => (
                    <option key={i} value={i}>
                      {r[0]}
                      {r[1] ? ` (${r[1]} mm)` : ''}
                    </option>
                  ))}
                </select>
              </div>
              {REFS[refTypeIdx][1] === 0 && (
                <div className="grow">
                  <label htmlFor="refCustom">Its real length</label>
                  <div className="unit">
                    <input
                      type="number"
                      id="refCustom"
                      inputMode="decimal"
                      min="0.1"
                      step="any"
                      value={refCustomVal}
                      onChange={(e) => {
                        setRefCustomVal(e.target.value);
                        mStateRef.current.refCustomVal = e.target.value;
                        syncMeasureReactState();
                        drawMeasureCanvas();
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
            <p className="small">{measureHelpText}</p>
            <div className="mwrap" ref={mwrapRef}>
              <canvas
                ref={mcanvasRef}
                onPointerDown={handleMeasurePointerDown}
                onPointerMove={handleMeasurePointerMove}
                onPointerUp={handleMeasurePointerUp}
                onPointerCancel={handleMeasurePointerUp}
              />
            </div>
            <div className="actions">
              <button
                type="button"
                disabled={!currentPxPerMm || measureMode === 'measure'}
                onClick={() => {
                  if (!getPxPerMm()) return;
                  const ms = mStateRef.current;
                  const nextItem: MeasureLine = {
                    label: `Measurement ${ms.items.length + 1}`,
                    pts: [],
                  };
                  ms.items.push(nextItem);
                  ms.activeIdx = ms.items.length - 1;
                  ms.mode = 'measure';
                  syncMeasureReactState();
                }}
              >
                Add a measurement
              </button>
              <button
                type="button"
                className="quiet"
                onClick={() => {
                  const ms = mStateRef.current;
                  ms.ref = [];
                  ms.mode = 'ref';
                  ms.activeIdx = null;
                  ms.items = ms.items.filter((it) => it.pts.length === 2);
                  syncMeasureReactState();
                  drawMeasureCanvas();
                }}
              >
                Redo the reference
              </button>
            </div>
            <ul className="mlist">
              {measureItems.map((it, i) => {
                const v =
                  it.pts.length === 2 && currentPxPerMm
                    ? ptDist(it.pts[0], it.pts[1]) / currentPxPerMm
                    : 0;
                return (
                  <li key={i}>
                    <input
                      type="text"
                      value={it.label}
                      aria-label={`Name of measurement ${i + 1}`}
                      onChange={(e) => {
                        const val = e.target.value.slice(0, 60) || 'Measurement';
                        mStateRef.current.items[i].label = val;
                        syncMeasureReactState();
                        drawMeasureCanvas();
                      }}
                    />
                    <span className="mval">
                      {it.pts.length === 2 && v ? `${mm(v)} mm` : 'not placed yet'}
                    </span>
                    <button
                      type="button"
                      className="quiet"
                      onClick={() => {
                        const ms = mStateRef.current;
                        ms.items.splice(i, 1);
                        if (ms.activeIdx === i) {
                          ms.activeIdx = null;
                          ms.mode = 'idle';
                        }
                        syncMeasureReactState();
                        drawMeasureCanvas();
                      }}
                    >
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="small muted">
              For the best accuracy, shoot straight on from a metre or more away,
              with the reference flat beside the object and level with the surface
              you measure.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

interface ParamRowProps {
  idPrefix: string;
  param: PartParam;
  factor: number;
  showCheck: boolean;
  boxSize: [number, number, number];
  onEdit: (newVal: number) => boolean;
}

function ParamRow({
  idPrefix,
  param,
  factor,
  showCheck,
  boxSize,
  onEdit,
}: ParamRowProps) {
  const displayVal = num2(param.mm * factor);
  const [valStr, setValStr] = useState(displayVal);

  useEffect(() => {
    setValStr(num2(param.mm * factor));
  }, [param.mm, factor]);

  function commitValue(raw: string) {
    const v = Number(raw);
    if (raw === '' || !isFinite(v)) {
      setValStr(displayVal);
      return;
    }
    if (Math.abs(v - param.mm * factor) < 1e-6) return;
    if (onEdit(v) === false) {
      setValStr(displayVal);
    }
  }

  const isNeeds = param.source === 'estimate' && param.critical;
  let checkInfo: { ok: boolean; text: string } | null = null;
  if (showCheck && param.check) {
    const axisIdx = { x: 0, y: 1, z: 2 }[param.check];
    const measured = boxSize[axisIdx];
    const want = param.mm * factor;
    const ok = Math.abs(measured - want) <= Math.max(0.4, want * 0.01);
    checkInfo = {
      ok,
      text: ok
        ? `Built part matches: ${mm(measured)} mm along ${param.check.toUpperCase()}`
        : `Built part is ${mm(measured)} mm along ${param.check.toUpperCase()}, not ${mm(want)} mm`,
    };
  }

  return (
    <div className={`prow ${isNeeds ? 'needs' : ''}`}>
      <div className="ptop">
        <label htmlFor={idPrefix}>{param.label}</label>
        <span className={`src src-${param.source}`}>
          {SOURCES[param.source]}
          {param.critical ? ', critical' : ''}
        </span>
      </div>
      <div className="unit">
        <input
          type="number"
          step="any"
          id={idPrefix}
          inputMode="decimal"
          value={valStr}
          onChange={(e) => setValStr(e.target.value)}
          onBlur={(e) => commitValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitValue((e.target as HTMLInputElement).value);
            }
          }}
        />
      </div>
      {param.note && param.source !== 'standard' && param.source !== 'user' && (
        <p className="pnote">{param.note}</p>
      )}
      {checkInfo && (
        <p className={`pchk ${checkInfo.ok ? 'ok' : 'bad'}`}>{checkInfo.text}</p>
      )}
    </div>
  );
}
