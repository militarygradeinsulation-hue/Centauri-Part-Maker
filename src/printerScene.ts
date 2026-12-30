import * as THREE from 'three';

/**
 * Generates a procedural brushed / PEI powder-coated normal/bump texture
 * with zero external file dependencies.
 */
export function createBuildPlateTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const size = 256;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#22262b';
  ctx.fillRect(0, 0, size, size);

  // Subtle PEI powder-coat speckle + fine grid markings
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    const v = 30 + (i % 16);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

/**
 * Generates a soft radial contact shadow CanvasTexture for grounding 3D objects.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(8, 14, 22, 0.42)');
  grad.addColorStop(0.55, 'rgba(8, 14, 22, 0.16)');
  grad.addColorStop(1, 'rgba(8, 14, 22, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a multi-part composite procedural 3D model of the Elegoo Centauri Carbon
 * printer frame, build plate, corner pillars, XY gantry rails, and toolhead carriage
 * (10 distinct architectural parts across 3 silhouette scales, varied roughness/metalness,
 * bottom-center grounded on Z=0).
 */
export function createCentauriPrinterGroup(
  bedSize: number,
  renderer: THREE.WebGLRenderer
): THREE.Group {
  const group = new THREE.Group();
  const h = bedSize / 2;

  // Varied PBR materials across adjacent structural parts
  const frameAlloyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#27313B').convertSRGBToLinear(),
    roughness: 0.45,
    metalness: 0.78,
  });

  const peiPlateMat = new THREE.MeshStandardMaterial({
    map: createBuildPlateTexture(renderer),
    roughness: 0.72,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  const anodizedRailMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6C7D8C').convertSRGBToLinear(),
    roughness: 0.2,
    metalness: 0.92,
  });

  const carbonCarriageMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#192028').convertSRGBToLinear(),
    roughness: 0.55,
    metalness: 0.35,
  });

  const amberAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#EFA51A').convertSRGBToLinear(),
    roughness: 0.3,
    metalness: 0.15,
  });

  // 1. Primary Silhouette: Beveled PEI Spring-Steel Build Plate (ExtrudeGeometry)
  const plateShape = new THREE.Shape();
  const r = 8;
  plateShape.moveTo(-h + r, -h);
  plateShape.lineTo(h - r, -h);
  plateShape.quadraticCurveTo(h, -h, h, -h + r);
  plateShape.lineTo(h, h - r);
  plateShape.quadraticCurveTo(h, h, h - r, h);
  plateShape.lineTo(-h + r, h);
  plateShape.quadraticCurveTo(-h, h, -h, h - r);
  plateShape.lineTo(-h, -h + r);
  plateShape.quadraticCurveTo(-h, -h, -h + r, -h);
  // Front alignment tab on the PEI sheet
  plateShape.moveTo(-26, -h);
  plateShape.lineTo(-22, -h - 9);
  plateShape.lineTo(22, -h - 9);
  plateShape.lineTo(26, -h);

  const plateGeom = new THREE.ExtrudeGeometry(plateShape, {
    depth: 2.2,
    bevelEnabled: true,
    bevelThickness: 0.4,
    bevelSize: 0.4,
    bevelSegments: 2,
  });
  const plateMesh = new THREE.Mesh(plateGeom, peiPlateMat);
  plateMesh.position.set(0, 0, -2.6);
  plateMesh.receiveShadow = true;
  group.add(plateMesh);

  // 2. Primary Silhouette: Heated Bed Sub-Chassis Base
  const subBedMesh = new THREE.Mesh(
    new THREE.BoxGeometry(bedSize - 8, bedSize - 8, 5),
    frameAlloyMat
  );
  subBedMesh.position.set(0, 0, -5.5);
  group.add(subBedMesh);

  // 3–6. Secondary Read: Four Corner Vertical Extrusion Pillars (offset outside build volume)
  const pillarOffset = h + 14;
  const pillarGeom = new THREE.BoxGeometry(9, 9, bedSize + 18);
  const cornerCoords: Array<[number, number]> = [
    [-pillarOffset, -pillarOffset],
    [pillarOffset, -pillarOffset],
    [pillarOffset, pillarOffset],
    [-pillarOffset, pillarOffset],
  ];
  cornerCoords.forEach(([cx, cy]) => {
    const pillar = new THREE.Mesh(pillarGeom, frameAlloyMat);
    pillar.position.set(cx, cy, (bedSize + 6) / 2 - 6);
    group.add(pillar);
  });

  // 7–8. Secondary Read: Upper CoreXY Linear Guide Rods (Lathe/Cylinder along X and Y)
  const topZ = bedSize + 6;
  const railGeom = new THREE.CylinderGeometry(2.4, 2.4, pillarOffset * 2, 16);
  const railBack = new THREE.Mesh(railGeom, anodizedRailMat);
  railBack.rotation.z = Math.PI / 2;
  railBack.position.set(0, pillarOffset, topZ);
  group.add(railBack);

  const railFront = new THREE.Mesh(railGeom, anodizedRailMat);
  railFront.rotation.z = Math.PI / 2;
  railFront.position.set(0, -pillarOffset, topZ);
  group.add(railFront);

  // 9. Secondary Read: X-Axis Carbon Gantry Bridge parked near back
  const gantryY = h - 22;
  const xBridge = new THREE.Mesh(
    new THREE.BoxGeometry(pillarOffset * 2 - 4, 7, 7),
    anodizedRailMat
  );
  xBridge.position.set(0, gantryY, topZ);
  group.add(xBridge);

  // 10. Accent Detail: Centauri Carbon Toolhead Shroud + Brass/Amber Nozzle Tip (LatheGeometry)
  const toolheadGroup = new THREE.Group();
  toolheadGroup.position.set(0, gantryY, topZ);

  const shroud = new THREE.Mesh(new THREE.BoxGeometry(24, 22, 28), carbonCarriageMat);
  shroud.position.set(0, -4, -4);
  toolheadGroup.add(shroud);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(24.6, 22.4, 3.2), amberAccentMat);
  stripe.position.set(0, -4, -2);
  toolheadGroup.add(stripe);

  const nozzlePoints = [
    new THREE.Vector2(0.4, 0),
    new THREE.Vector2(2.2, 3.5),
    new THREE.Vector2(2.2, 7),
    new THREE.Vector2(4.0, 9),
    new THREE.Vector2(0, 9),
  ];
  const nozzleGeom = new THREE.LatheGeometry(nozzlePoints, 16);
  nozzleGeom.rotateX(Math.PI / 2);
  const nozzleMesh = new THREE.Mesh(nozzleGeom, amberAccentMat);
  nozzleMesh.position.set(0, -4, -24);
  toolheadGroup.add(nozzleMesh);

  group.add(toolheadGroup);

  return group;
}
