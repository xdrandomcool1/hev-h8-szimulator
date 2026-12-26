// KÖZÖS SZERZŐDÉS. Minden modul ezekre a típusokra épül. Módosítani csak a koordinátor módosítja.
//
// Világkoordináta ("világ"): x = kelet, y = észak, h = magasság (m Bf.), méter, origó: Örs kifelé megállópont.
// three.js: X = x, Y = h, Z = -y. (core/coords.ts)
// s = hossz a vágány tengelyén, MENETIRÁNYBAN mérve (out: Örs→Gödöllő, in: Gödöllő→Örs).
// Kilométer ("km") = a kifelé vágány s értéke, erre vetítünk minden vonalhoz kötött dolgot.

export type TrackId = 'out' | 'in';

export interface Structure { kind: 'bridge' | 'cutting' | 'embankment'; s0: number; s1: number; osm?: number; note?: string }

/** Egy fővágány, egyenletes lépésközzel mintavételezve (i. pont: s = i*step, az utolsó pont: s = length). */
export interface TrackLineData {
  id: TrackId; length: number; step: number;
  x: number[]; y: number[];
  /** sínkorona magassága, m Bf. */
  h: number[];
  /** túlemelés méterben; + = a menetirány szerinti jobb sín magasabb */
  cant: number[];
  /** [s0, s1, km/h] teljes lefedéssel */
  speed: [number, number, number][];
  structures: Structure[];
  /** megállópontok s értéke (vonat eleje), a megálló indexe szerint (0 = Örs … 19 = Gödöllő) */
  stops: number[];
}
/** Mellékvágány, állomási/tároló/összekötő vágány. */
export interface AuxTrackData { osm: number; name?: string; ref?: string; service?: string; x: number[]; y: number[]; h: number[]; electrified: boolean; nodes: number[] }
export interface SwitchData { node: number; x: number; y: number; h: number; /** az itt összefutó vágányok OSM út-azonosítói */ ways: number[] }
export interface CrossingData { node: number; x: number; y: number; h: number; km: number; kind: 'road' | 'foot'; tags: Record<string, string>; /** az utat adó OSM-út, ha ismert */ way?: number; roadAngle?: number; roadWidth?: number }
export interface TrackFile { version: number; tracks: TrackLineData[]; aux: AuxTrackData[]; switches: SwitchData[]; crossings: CrossingData[] }

export interface PlatformInfo { osm: number; out?: PlatformSide; in?: PlatformSide; outbound?: PlatformSide; inbound?: PlatformSide; shelter?: string; poly: number[] | null; tags: Record<string, string> | null }
export interface PlatformSide { side: 'left' | 'right'; edgeOffset: number; length: number }
export interface StationData { index: number; name: string; minutes: number; out: { s: number; x: number; y: number }; in: { s: number; x: number; y: number }; platforms: PlatformInfo[] }

export type Tags = Record<string, string>;
export interface OsmNode { i: number; t: Tags; x: number; y: number }
export interface OsmWay { i: number; t: Tags; p: number[]; n?: number[] }
export interface OsmArea { i: number; t: Tags; o: number[][]; h: number[][] }
export interface OsmFile { nodes: OsmNode[]; ways: OsmWay[]; areas: OsmArea[] }

// ---------------------------------------------------------------------------------
// Világdarabok (a workerben készülnek)

/** line: 500 m a kilométertengely mentén; area: 500×500 m-es négyzet; global: egyszer, mindig betöltve. */
export type ChunkKind = 'line' | 'area' | 'global';
export interface ChunkSpec {
  id: string; kind: ChunkKind;
  /** a darab helyi origója; minden geometria ehhez képest, Float32-ben */
  ox: number; oy: number; oh: number;
  /** line: km-tartomány */
  km0?: number; km1?: number;
  /** area: a négyzet bal alsó sarka és mérete */
  x0?: number; y0?: number; size?: number;
  /** befoglaló gömb sugara az origó körül (becslés, a betöltési döntéshez) */
  radius: number;
}

/** Láthatósági sáv: a kamera távolsága a darab(rész)től, méterben. */
export type Range = [from: number, to: number];

export interface MeshPart {
  /** kulcs az anyagtárban (render/materials) vagy 'sign' (a darab saját feliratatlasza) */
  material: string;
  position: Float32Array; normal: Float32Array; uv: Float32Array;
  /** rgb 0..255, normalizált; hiánya = fehér */
  color?: Uint8Array;
  index: Uint32Array;
  range: Range; cast: boolean;
}
export interface InstancePart {
  /** kulcs a modelltárban (render/models) */
  model: string;
  /** 16 float példányonként, a darab origójához képest, three tengelyekkel */
  matrix: Float32Array;
  /** 3 float példányonként, szorzószín */
  color?: Float32Array;
  range: Range;
}
export interface ChunkOutput { meshes: MeshPart[]; instances: InstancePart[]; atlas?: ImageBitmap }

// ---------------------------------------------------------------------------------
// Szerelvények megjelenítése (sim → vehicle)

export type Livery = 'dark' | 'turquoise';
export interface ConsistSpec {
  /** 1 = kisegység (M+P+M), 2 = nagyegység */
  units: 1 | 2; livery: Livery; numbers: string[];
}
/** Egy vonat teljes látható állapota egy képkockában. */
export interface TrainPose {
  id: string; spec: ConsistSpec;
  track: TrackId;
  /** a vonat ELEJE a vágány s-ében, és a menetirány a vágányhoz képest (1 = s növekszik) */
  s: number; dir: 1 | -1;
  speed: number;
  /** ajtónyitás 0..1 a MENETIRÁNY szerinti bal/jobb oldalon */
  doorL: number; doorR: number;
  headlight: 0 | 1 | 2; tail: boolean; interiorLight: boolean;
  /** áramszedő 0 = lent, 1 = fent */
  panto: number;
  destination: string;
  /** kocsivégi visszajelzők */
  brakeLamp: boolean; parkingBrake: boolean;
}
