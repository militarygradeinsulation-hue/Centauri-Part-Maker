export type ParamSource = 'user' | 'photo' | 'standard' | 'estimate';

export interface PartParam {
  key: string;
  label: string;
  mm: number;
  source: ParamSource;
  note?: string;
  critical: boolean;
  check?: 'x' | 'y' | 'z' | null;
}

export interface ShapeNode {
  type: string;
  radius?: number | string;
  radius2?: number | string;
  radii?: Array<number | string>;
  size?: Array<number | string>;
  height?: number | string;
  round?: number | string;
  from?: Array<number | string>;
  to?: Array<number | string>;
  points?: Array<Array<number | string>>;
  ringRadius?: number | string;
  tubeRadius?: number | string;
  thickness?: number | string;
  blend?: number | string;
  inflate?: number | string;
  scale?: number;
  rotate?: Array<number | string>;
  translate?: Array<number | string>;
  center?: Array<number | string>;
  mirror?: string;
  repeat?: number | { count: number | string; axis?: string };
  child?: ShapeNode;
  children?: ShapeNode[];
}

export interface GroundingSource {
  uri: string;
  title: string;
}

export interface PartSpec {
  name: string;
  summary?: string;
  params: PartParam[];
  assumptions?: string[];
  print_notes?: string;
  model: ShapeNode;
  _sources?: GroundingSource[];
}

export interface HistoryItem {
  id: string;
  cloudId?: number;
  name: string;
  summary: string;
  dimensionsText: string;
  savedAt: string;
  spec: PartSpec;
}

export interface PhotoMeasureItem {
  label: string;
  mm: number;
}

export interface PhotoMeasures {
  refLabel: string;
  refMm: number;
  items: PhotoMeasureItem[];
}

export interface MeshData {
  pos: Float32Array;
  idx: Uint32Array;
  cell: number;
  shapes: number;
}

export interface BoundingBox {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
}
