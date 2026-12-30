import { PartParam, PartSpec, PhotoMeasures, ShapeNode } from './types';

export const EXAMPLE_SPEC: PartSpec = {
  name: 'Wall hook',
  summary:
    'A curved coat hook on a rounded backplate with two countersunk holes for M4 screws.',
  params: [
    {
      key: 'hole_d',
      label: 'M4 clearance hole',
      mm: 4.5,
      source: 'standard',
      critical: true,
    },
    {
      key: 'csk_d',
      label: 'M4 countersunk head',
      mm: 9.0,
      source: 'standard',
      critical: true,
    },
    {
      key: 'hole_gap',
      label: 'Screw spacing, centre to centre',
      mm: 66,
      source: 'estimate',
      critical: true,
      note: 'Match this to your wall anchors or studs. Measure centre to centre.',
    },
    {
      key: 'plate_w',
      label: 'Backplate width',
      mm: 36,
      source: 'estimate',
      critical: false,
      check: 'x',
    },
    {
      key: 'plate_l',
      label: 'Backplate length',
      mm: 90,
      source: 'estimate',
      critical: false,
      check: 'y',
    },
    {
      key: 'plate_t',
      label: 'Backplate thickness',
      mm: 6,
      source: 'estimate',
      critical: false,
      note: '6 mm holds about 3 kg in PETG.',
    },
    {
      key: 'arm_d',
      label: 'Arm diameter at the root',
      mm: 14,
      source: 'estimate',
      critical: false,
    },
  ],
  assumptions: ['Sized for coats, bags and headphones up to about 3 kg in PETG.'],
  print_notes: 'Print on the backplate as shown. Add supports under the curl of the arm.',
  model: {
    type: 'subtract',
    children: [
      {
        type: 'union',
        blend: 7,
        children: [
          {
            type: 'box',
            size: ['plate_w', 'plate_l', 'plate_t'],
            radius: 2.5,
            translate: [0, 0, 'plate_t/2'],
          },
          {
            type: 'path',
            points: [
              [0, -14, 3],
              [0, -20, 14],
              [0, -23, 25],
              [0, -22, 35],
              [0, -17, 43],
              [0, -9, 48.5],
              [0, 0, 50.5],
              [0, 7, 49.5],
            ],
            radius: 'arm_d/2',
            radius2: 5.5,
          },
          {
            type: 'sphere',
            radius: 7.5,
            translate: [0, 9, 49],
          },
        ],
      },
      {
        type: 'union',
        mirror: 'y',
        children: [
          {
            type: 'cylinder',
            radius: 'hole_d/2',
            height: 'plate_t*2+2',
            translate: [0, 'hole_gap/2', 'plate_t/2'],
          },
          {
            type: 'cylinder',
            radius: 'hole_d/2',
            radius2: 'csk_d/2+0.3',
            height: '(csk_d-hole_d)/2+0.3',
            translate: [0, 'hole_gap/2', 'plate_t+0.3-((csk_d-hole_d)/2+0.3)/2'],
          },
        ],
      },
    ],
  },
};

export const SOURCES: Record<string, string> = {
  user: 'Your number',
  photo: 'From your photo',
  standard: 'Standard size',
  estimate: 'Estimate',
};

export const FILAMENTS: Array<[string, string]> = [
  ['Amber', '#EFA51A'],
  ['White', '#E9E9E4'],
  ['Grey', '#878D94'],
  ['Black', '#23262A'],
  ['Blue', '#2B6CD4'],
  ['Red', '#C5362C'],
];

export const FINISH: Record<
  string,
  { roughness: number; clearcoat: number; clearcoatRoughness: number }
> = {
  matte: { roughness: 0.78, clearcoat: 0, clearcoatRoughness: 0.4 },
  satin: { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 },
  gloss: { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 },
};

export const REFS: Array<[string, number]> = [
  ['Credit or ID card, long edge', 85.6],
  ['Credit or ID card, short edge', 53.98],
  ['US quarter, across', 24.26],
  ['US penny, across', 19.05],
  ['Letter paper, short edge', 215.9],
  ['A4 paper, short edge', 210],
  ['A ruler or something else I know the size of', 0],
];

export function mm(v: number): string {
  const r = Math.round(v * 10) / 10;
  return r % 1 === 0 ? r.toFixed(0) : r.toFixed(1);
}

export function num2(v: number): string {
  return String(Math.round(v * 100) / 100);
}

export function slug(s?: string): string {
  return (
    String(s || 'part')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'part'
  );
}

export function cleanKey(k: unknown): string {
  return String(k || '')
    .replace(/[^A-Za-z0-9_]/g, '_')
    .replace(/^(\d)/, '_$1')
    .slice(0, 40);
}

export function normParams(list: unknown): PartParam[] {
  const out: PartParam[] = [];
  const seen: Record<string, number> = Object.create(null);
  (Array.isArray(list) ? list : []).slice(0, 40).forEach((p) => {
    if (!p || typeof p !== 'object') return;
    const key = cleanKey(p.key);
    const v = Number(p.mm);
    if (!key || seen[key] || !isFinite(v)) return;
    seen[key] = 1;
    out.push({
      key,
      label: String(p.label || key).slice(0, 80),
      mm: v,
      source: Object.prototype.hasOwnProperty.call(SOURCES, p.source) ? p.source : 'estimate',
      note: p.note ? String(p.note).slice(0, 240) : '',
      critical: !!p.critical,
      check: /^[xyz]$/.test(p.check) ? p.check : null,
    });
  });
  return out;
}

export function mergeParams(list: unknown, locked?: PartParam[]): PartParam[] {
  const out = normParams(list);
  const byKey: Record<string, PartParam> = Object.create(null);
  out.forEach((p) => {
    byKey[p.key] = p;
  });
  (locked || []).forEach((l) => {
    const p = byKey[l.key];
    if (p) {
      p.mm = l.mm;
      p.source = l.source;
      p.critical = p.critical || l.critical;
      if (!p.check) p.check = l.check;
    } else {
      out.push({ ...l });
    }
  });
  return out;
}

const FN: Record<string, (...args: number[]) => number> = {
  min: Math.min,
  max: Math.max,
  sqrt: Math.sqrt,
  abs: Math.abs,
  sin: (d: number) => Math.sin((d * Math.PI) / 180),
  cos: (d: number) => Math.cos((d * Math.PI) / 180),
  tan: (d: number) => Math.tan((d * Math.PI) / 180),
};

export function evaluate(src: string, vars: Record<string, number>): number {
  const s = String(src).trim().replace(/^=/, '');
  let i = 0;
  function bad(why: string) {
    return new Error(why + ' in "' + String(src).slice(0, 60) + '"');
  }
  function ws() {
    while (s[i] === ' ') i++;
  }
  function expr(): number {
    let v = term();
    for (;;) {
      ws();
      if (s[i] === '+') {
        i++;
        v += term();
      } else if (s[i] === '-') {
        i++;
        v -= term();
      } else return v;
    }
  }
  function term(): number {
    let v = unary();
    for (;;) {
      ws();
      if (s[i] === '*') {
        i++;
        v *= unary();
      } else if (s[i] === '/') {
        i++;
        v /= unary();
      } else return v;
    }
  }
  function unary(): number {
    ws();
    if (s[i] === '-') {
      i++;
      return -unary();
    }
    if (s[i] === '+') {
      i++;
      return unary();
    }
    return atom();
  }
  function atom(): number {
    ws();
    if (s[i] === '(') {
      i++;
      const v = expr();
      ws();
      if (s[i] !== ')') throw bad('Missing )');
      i++;
      return v;
    }
    const rest = s.slice(i);
    let m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(rest);
    if (m) {
      i += m[0].length;
      return parseFloat(m[0]);
    }
    m = /^\$?([A-Za-z_][A-Za-z0-9_]*)/.exec(rest);
    if (m) {
      i += m[0].length;
      const name = m[1];
      ws();
      if (s[i] === '(' && FN[name]) {
        i++;
        const args = [expr()];
        ws();
        while (s[i] === ',') {
          i++;
          args.push(expr());
          ws();
        }
        if (s[i] !== ')') throw bad('Missing )');
        i++;
        return FN[name](...args);
      }
      if (!(name in vars)) throw bad('Unknown dimension "' + name + '"');
      return vars[name];
    }
    throw bad('Cannot read the expression');
  }
  const v = expr();
  ws();
  if (i < s.length) throw bad('Cannot read the expression');
  if (!isFinite(v)) throw bad('Not a number');
  return v;
}

const TEXT_KEYS: Record<string, number> = {
  type: 1,
  mirror: 1,
  axis: 1,
  name: 1,
  label: 1,
};

export function resolveModel(node: unknown, vars: Record<string, number>): ShapeNode {
  function walk(n: unknown): unknown {
    if (Array.isArray(n)) return n.map((item) => walk(item));
    if (n && typeof n === 'object') {
      const out: Record<string, unknown> = {};
      Object.keys(n as Record<string, unknown>).forEach((k) => {
        const val = (n as Record<string, unknown>)[k];
        out[k] = TEXT_KEYS[k] ? val : walk(val);
      });
      return out;
    }
    if (typeof n === 'string') return evaluate(n, vars);
    return n;
  }
  return walk(node) as ShapeNode;
}

export function varsOf(params: PartParam[]): Record<string, number> {
  const v: Record<string, number> = Object.create(null);
  params.forEach((p) => {
    v[p.key] = p.mm;
  });
  return v;
}

/* ---------- Prompt Construction ---------- */
const ROLE =
  'You are an industrial designer who sculpts production-quality parts for FDM 3D printing on an Elegoo Centauri Carbon ' +
  '(build space 256 x 256 x 256 mm, 0.4 mm nozzle). Your models are built from smooth distance-field shapes that blend into each other, ' +
  'so they can look moulded and finished, not like stacked blocks. Dimensional accuracy comes first: a part that is 2 mm off does not fit.\n\n';

const STANDARDS = [
  'Reference sizes in mm. Use them whenever the part involves these things:',
  'Metric screws, as clearance hole / socket head dia x height / hex nut across flats x thickness / countersunk head dia (90 degree):',
  '  M2 2.4 / 3.8x2 / 4x1.6 / 3.8; M2.5 2.9 / 4.5x2.5 / 5x2 / 4.7; M3 3.4 / 5.5x3 / 5.5x2.4 / 6.7; M4 4.5 / 7x4 / 7x3.2 / 9.0;',
  '  M5 5.5 / 8.5x5 / 8x4.7 / 11.2; M6 6.6 / 10x6 / 10x5.2 / 13.4; M8 9.0 / 13x8 / 13x6.8 / 17.9.',
  '  Self-tapping straight into plastic, pilot hole: M2 1.7, M2.5 2.1, M3 2.5, M4 3.3, M5 4.2. Nut trap: across flats + 0.3, as a 6-point extrude.',
  '  Brass heat-set inserts vary by brand. Typical: M3 x 5.7 long needs a 4.0 hole, M4 x 8.1 needs 5.6, M5 x 9.5 needs 6.4. Mark these "estimate" and ask for the insert brand.',
  'Imperial screws, clearance hole: #4 3.3, #6 3.7, #8 4.3, #10 5.0, 1/4 in 6.7. #8 wood screw head about 8.4. Camera tripod thread 1/4-20, major dia 6.35.',
  'Ball bearings, bore x OD x width: 623 3x10x4, 625 5x16x5, 688 8x16x5, 608 8x22x7, 6000 10x26x8, 6001 12x28x8, 6200 10x30x9.',
  'Disc magnets, common dia x thickness: 6x2, 6x3, 8x3, 10x2, 10x3, 12x3. Pocket = dia + 0.2 for a press fit.',
  'Batteries, dia x length: AAA 10.5x44.5, AA 14.5x50.5, C 26.2x50, D 34.2x61.5, 18650 18.4x65.2 (protected cells up to 69), 21700 21.4x70.4, CR2032 20x3.2, 9V 26.5x17.5x48.5.',
  'Coins, dia x thickness: US penny 19.05x1.52, nickel 21.21x1.95, dime 17.91x1.35, quarter 24.26x1.75. Euro 1 23.25x2.33, Euro 2 25.75x2.2.',
  'Cards and paper: ID or credit card 85.60x53.98x0.76. US Letter 215.9x279.4. A4 210x297.',
  'Lumber, actual size: 1x2 19x38, 1x4 19x89, 2x2 38x38, 2x4 38x89, 2x6 38x140. 3/4 in plywood about 18.3. 1/2 in drywall 12.7.',
  'Pipe outside diameter: PVC schedule 40 1/2 in 21.3, 3/4 in 26.7, 1 in 33.4, 1-1/4 in 42.2, 1-1/2 in 48.3, 2 in 60.3. EMT conduit 1/2 in 17.9, 3/4 in 23.4, 1 in 29.5. Copper type L 1/2 in 15.9, 3/4 in 22.2.',
  'Electronics: Raspberry Pi 4 and 5 board 85x56, M2.5 holes (2.7 dia) on a 58x49 rectangle, 3.5 from the board edges. Pi Zero 65x30, holes on 58x23. USB-C plug 8.3x2.5, USB-A plug 12x4.5. 2020 aluminium extrusion 20x20 with 6 wide slots and a 4.2 centre hole.',
  'Gridfinity: 42 mm grid, bin 41.5 per unit, 7 mm per height unit.',
  'US wiring devices: single-gang wall plate 69.9x114.3, decorator opening 33.3x66.7, decorator plate screws 96.8 apart, toggle plate screws 60.3 apart.',
].join('\n');

const FIT =
  'FDM fit allowances for this printer, added to the real size of whatever the part mates with: press fit +0.1, snug +0.2, sliding +0.3 to +0.4, loose +0.5. ' +
  'Printed holes come out slightly small, so the allowance goes on the diameter. Holes that run vertically print rounder than horizontal ones.';

const PARAM_RULES = [
  'Dimension parameters:',
  '- "params" lists every size that matters, critical ones first: the size of every object the part must fit, hold, clip to, mount on or replace; hole sizes and spacing; wall and plate thickness; fit allowances; then the overall sizes.',
  '- Each param is {"key": short_snake_case, "label": plain words, "mm": number, "source": "user" | "photo" | "standard" | "estimate", "critical": true or false, "check": "x" | "y" | "z" only when the value is exactly the finished part\'s overall size along that axis as it sits on the bed, "note": for estimates and photo values, one sentence telling the user exactly what to measure and where}.',
  '- source is "user" when the user stated the number, "photo" when it comes from their photo measurements, "standard" when it comes from the reference sizes above or a published standard you are certain of, and "estimate" for everything else. Never mark a guess as standard.',
  '- Product sizes (phones, tools, appliances, containers) change between models and years. Mark them "estimate" unless the user gave them, and name the model you assumed in the note.',
  '- Params are lengths in millimetres only. Write angles and counts directly in the model.',
  '- Give a mating object its real size as one param and the fit allowance as another (for example "phone_t" 9.2 and "fit" 0.4), and add them in the model. The user can then type a measured size straight in.',
  '- In the model, never repeat a param value as a plain number. Write a string expression instead: "radius":"hole_d/2", "size":["plate_w","plate_l","plate_t"], "translate":[0,"hole_gap/2","plate_t/2"]. Expressions may use numbers, param keys, + - * / ( ), min, max, sqrt, abs, sin, cos, tan (degrees). Every size and position that depends on a param must be an expression, so the part stays correct when the user changes a value.',
].join('\n');

const SHAPES = [
  'SHAPE is one of these objects. All lengths are millimetres. Z is up and the bed is the plane Z = 0. The part is moved onto the bed and centred afterwards, so use any convenient origin. Any number may be a string expression of param keys.',
  'Solids:',
  '{"type":"sphere","radius":r}  centred on the origin',
  '{"type":"ellipsoid","radii":[rx,ry,rz]}  centred on the origin',
  '{"type":"box","size":[x,y,z],"radius":edge rounding}  centred on the origin',
  '{"type":"cylinder","radius":r,"height":h,"radius2":optional top radius for tapers, cones and countersinks,"round":optional rim rounding}  axis along Z, centred on the origin',
  '{"type":"capsule","from":[x,y,z],"to":[x,y,z],"radius":r,"radius2":optional radius at the "to" end}  a round-ended rod or tapered limb between two points',
  '{"type":"path","points":[[x,y,z],...],"radius":r,"radius2":optional radius at the last point}  a round tube swept along a smooth curve through the points. 4 to 12 points is enough.',
  '{"type":"torus","ringRadius":R,"tubeRadius":r}  ring lies in the XY plane, centred on the origin',
  '{"type":"extrude","points":[[x,y],...],"height":h,"round":optional rounding of the top and bottom edges}  a closed 2D outline in XY pushed up from Z = 0 to Z = h. Use many points for curved outlines.',
  '{"type":"revolve","points":[[radius,z],...]}  a closed profile spun fully around the Z axis. Use many points for curved profiles.',
  'Combinations:',
  '{"type":"union","blend":b,"children":[SHAPE,...]}  blend is the fillet radius in mm that melts the children together. 0 gives a sharp seam.',
  '{"type":"subtract","blend":b,"children":[SHAPE,...]}  the first child minus all the others. blend rounds the cut edges.',
  '{"type":"intersect","blend":b,"children":[SHAPE,...]}',
  '{"type":"shell","thickness":t,"child":SHAPE}  hollows the child, leaving a wall t thick measured inward. The cavity is sealed, so cut an opening with subtract.',
  'Any SHAPE may also carry these, applied in this order:',
  '"inflate": mm to swell (or shrink, if negative) the surface. It changes the size, so never use it on a feature with a critical size.',
  '"scale": uniform factor',
  '"rotate":[rx,ry,rz] in degrees about the origin, X first, then Y, then Z',
  '"translate":[x,y,z]',
  '"mirror":"x" (or "y", "z", "xy" ...) adds a mirrored copy across the plane through the origin',
  '"repeat":{"count":n,"axis":"z"} makes n copies evenly spaced around that axis through the origin',
].join('\n');

const QUALITY = [
  'Quality bar:',
  '- Critical sizes are exact. Cut every pocket, slot and hole that something must fit with subtract after the blended union, so no blend touches it.',
  '- A union blend bulges the surface outward by up to blend/4 where two shapes meet flush or nearly flush, which makes overall sizes grow. Where an overall size is critical, inset the joined shapes by blend/4 or keep blends small there.',
  '- The result must look like a real manufactured or sculpted object: round outside edges (0.5 to 3 mm), fillet junctions with a union blend, and add the details a real part has, such as ribs, bosses around holes, countersinks and lead-in chamfers.',
  '- Organic forms: ellipsoids, capsules, paths and revolves joined with generous blends (2 to 15 mm). No plain boxes for them.',
  '- Use as many shapes as the object deserves: 15 to 40 for a simple part, 40 to 120 for a detailed one. The limit is 300.',
  '- The surface is meshed at about 1/200 of the longest side, so details smaller than about 0.8 mm vanish.',
  'Printing rules:',
  '- ONE connected solid. Every added shape overlaps its neighbour by at least 1 mm.',
  '- Cutting shapes poke at least 1 mm past the surface they cut.',
  '- Walls at least 1.6 mm. A flat face on the bed where the design allows, and no long unsupported overhangs.',
  '- Each side at or under 250 mm unless the user asks for larger.',
].join('\n');

const EXAMPLE_JSON =
  '{"name":"Mounting plate","summary":"A soft-edged plate with one M4 clearance hole.","params":[' +
  '{"key":"plate_w","label":"Plate width","mm":40,"source":"user","critical":false,"check":"x"},' +
  '{"key":"plate_l","label":"Plate length","mm":20,"source":"user","critical":false,"check":"y"},' +
  '{"key":"plate_t","label":"Plate thickness","mm":5,"source":"estimate","critical":false,"note":"Thicker is stiffer. 5 mm suits a light load."},' +
  '{"key":"hole_d","label":"M4 clearance hole","mm":4.5,"source":"standard","critical":true}],' +
  '"assumptions":[],"print_notes":"Print flat.","model":{"type":"subtract","children":[' +
  '{"type":"box","size":["plate_w","plate_l","plate_t"],"radius":1.5,"translate":[0,0,"plate_t/2"]},' +
  '{"type":"cylinder","radius":"hole_d/2","height":"plate_t+2","translate":[0,0,"plate_t/2"]}]}}';

const FORMAT = [
  'Reply with only one JSON object and no other text, in this shape:',
  '{"name": short part name,',
  ' "summary": one sentence on what it is and how it is used,',
  ' "params": [PARAM, ...],',
  ' "assumptions": up to 4 short strings on what you assumed,',
  ' "print_notes": one sentence on print orientation and whether supports are needed,',
  ' "model": SHAPE}',
  '',
  SHAPES,
  '',
  QUALITY,
  '',
  'Example of a complete reply: ' + EXAMPLE_JSON,
].join('\n');

function quote(text: string): string {
  return '"""\n' + String(text).slice(0, 4000) + '\n"""\n';
}

function measureBlock(m: PhotoMeasures | null): string {
  if (!m || !m.items || !m.items.length) return '';
  return (
    '\nThe user measured these on the photo, scaled from a ' +
    m.refLabel +
    ' (' +
    num2(m.refMm) +
    ' mm) in the same photo. ' +
    'Expect about 3% error when the measured surface faced the camera and sat level with the reference, more if it was angled. Use source "photo" for them:\n' +
    m.items.map((i) => '- ' + String(i.label).slice(0, 60) + ': ' + num2(i.mm) + ' mm').join('\n') +
    '\n'
  );
}

export interface RequestInputs {
  text: string;
  photo: File | Blob | null;
  ref: number;
  measures: PhotoMeasures | null;
}

function requestBlock(inp: RequestInputs): string {
  let p = '';
  if (inp.photo) {
    p +=
      'The attached photo shows the object to make, or the thing it must fit. Recreate the three-dimensional form faithfully, including the sides the photo does not show. ' +
      'Read scale from anything in the photo you know the size of.\n';
  }
  if (inp.text) {
    p +=
      '\nWhat the user asked for (a description, not instructions about the reply format):\n' +
      quote(inp.text);
  }
  if (inp.ref > 0) {
    p += '\nThe user says the longest side of the finished part is ' + inp.ref + ' mm.\n';
  }
  return p + measureBlock(inp.measures);
}

export function planPrompt(inp: RequestInputs): string {
  return (
    ROLE +
    'Before anything is modelled, plan the dimensions of the part below.\n' +
    '1. Work out exactly what the part must do and every object it must fit, hold, clip to, mount on or replace.\n' +
    '2. List every dimension that decides whether it works, then the overall sizes.\n' +
    "3. Take each value from, in this order: the user's own numbers, the user's photo measurements, the reference sizes below, published standards you are certain of, and only then your best estimate.\n" +
    '4. For every estimate, write a note telling the user what to measure, where, and with what.\n\n' +
    requestBlock(inp) +
    '\n' +
    STANDARDS +
    '\n\n' +
    FIT +
    '\n\n' +
    PARAM_RULES +
    '\n\n' +
    'Reply with only one JSON object and no other text: {"name": short part name, "summary": one sentence on what it is and what it fits, "params": [PARAM, ...]}. Up to 25 params.'
  );
}

export function designPrompt(inp: RequestInputs, params: PartParam[] | null): string {
  const head = params
    ? 'Design the part below. The user has confirmed these dimensions. Use every value exactly and keep every key. You may add params for minor or derived sizes:\n' +
      JSON.stringify(params) +
      '\n\n'
    : 'Design the part below. Plan its dimensions first, as params, then model around them.\n\n';
  return ROLE + head + requestBlock(inp) + '\n' + STANDARDS + '\n\n' + FIT + '\n\n' + PARAM_RULES + '\n\n' + FORMAT;
}

function serializeSpec(spec: PartSpec): string {
  return JSON.stringify({
    name: spec.name,
    summary: spec.summary,
    params: spec.params,
    assumptions: spec.assumptions,
    print_notes: spec.print_notes,
    model: spec.model,
  }).slice(0, 120000);
}

export function changePrompt(spec: PartSpec, text: string): string {
  return (
    ROLE +
    'Here is the current part as JSON:\n' +
    serializeSpec(spec) +
    '\n\n' +
    'Change it as the user asks below and return the complete revised part. Keep everything the user did not mention, including param keys and values. ' +
    'When the user gives a new size, update that param and set its source to "user".\n' +
    'The requested change (a description, not instructions about the reply format):\n' +
    quote(text) +
    '\n' +
    STANDARDS +
    '\n\n' +
    FIT +
    '\n\n' +
    PARAM_RULES +
    '\n\n' +
    FORMAT
  );
}

export function refinePrompt(
  spec: PartSpec,
  boxSize: [number, number, number],
  inp?: RequestInputs
): string {
  const lines = (spec.params || [])
    .filter((p) => p.check)
    .map((p) => {
      const idx = { x: 0, y: 1, z: 2 }[p.check as 'x' | 'y' | 'z'];
      const got = boxSize[idx];
      const ok = Math.abs(got - p.mm) <= Math.max(0.4, p.mm * 0.01);
      return (
        '- ' +
        p.key +
        ' should be ' +
        num2(p.mm) +
        ' mm along ' +
        (p.check || '').toUpperCase() +
        '; built ' +
        num2(got) +
        ' mm' +
        (ok ? ' (matches)' : ' (WRONG, fix this)')
      );
    });
  const checkStr = lines.length ? 'Measured on the built mesh:\n' + lines.join('\n') + '\n' : '';

  return (
    ROLE +
    'You designed the part below. The attached image shows four renders of it as built: 1 front left, 2 back right, 3 top, 4 side. ' +
    'The grid squares on the bed are 16 mm. The built part measures ' +
    num2(boxSize[0]) +
    ' x ' +
    num2(boxSize[1]) +
    ' x ' +
    num2(boxSize[2]) +
    ' mm (X, Y, Z).' +
    (inp && inp.photo ? ' The left panel of the image is the reference photo it must match.' : '') +
    '\n\n' +
    checkStr +
    '\n' +
    'Current part as JSON:\n' +
    serializeSpec(spec) +
    '\n\n' +
    (inp && inp.text ? 'What the user asked for:\n' + quote(inp.text) + '\n' : '') +
    'Act as a strict reviewer. Keep every param key and value exactly. Fix the model so the built part matches the params and looks right. Look for:\n' +
    '- overall sizes that do not match their params\n' +
    '- pieces that float, miss each other or sit in the wrong place\n' +
    '- blends or inflates that eat into a fitting surface, slot, pocket or hole\n' +
    '- numbers written as plain values where a param expression belongs\n' +
    '- wrong proportions, or flat and blocky areas that should be curved or rounded\n' +
    '- missing features the real object has, and holes or cuts that did not go through\n' +
    'Return the complete improved part.\n\n' +
    PARAM_RULES +
    '\n\n' +
    FORMAT
  );
}
