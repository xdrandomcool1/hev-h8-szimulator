import { Matrix4 } from 'three';
import type { AuxTrackData, CrossingData, SwitchData, TrackFile, TrackId, TrackLineData } from './types.ts';
import { clamp } from './coords.ts';

export interface TrackPoint { x: number; y: number; h: number; /** irányszög rad, kelettől balra */ heading: number; /** emelkedő, + = menetirányban fel */ grade: number; cant: number }
export interface Projection { s: number; /** előjeles oldaltávolság, + = menetirány szerint jobbra */ d: number; dist: number }

/** Összefüggő mellékvágány-lánc (több OSM-út), 1 m körüli egyenletes mintavétellel, a kitérő csúcsától. */
export interface ChainData { osm: number[]; kind: 'hev' | 'mav'; electrified: boolean; service?: string; disused: boolean; /** csarnokban futó szakaszok (s) */ shed: [number, number][]; x: number[]; y: number[]; h: number[]; length: number; n: number }
/** Kitérő: a szülővágány s pontján (a csúcsnál) ágazik ki a gyerek. */
export interface TurnoutData { node: number; /** az OSM-csomópont helye */ x: number; y: number; parent: TrackId | number; /** a csúcs helye a szülőn */ s: number; /** a szülő s-ének melyik irányába nyílik */ dir: 1 | -1; /** a csúcs felől a nyílás irányába nézve: 1 = jobbra, -1 = balra */ hand: 1 | -1; child: 'in' | number; /** a gyerek eleje vagy vége csatlakozik */ atStart: boolean }
export interface UnderData { km: number; x: number; y: number; angle: number; way: number; kind: 'culvert' | 'foot' | 'road'; name?: string }
/** A track.json bővítménye a típusszerződésen felül. */
export interface TrackExtra { chains: ChainData[]; turnouts: TurnoutData[]; /** a vágány alatti átjárók, átereszek (OSM tunnel) */ unders: UnderData[]; /** a vágányt hordó hidak alatt átvezető utak, vizek */ beneath: { km: number; way: number; angle: number; kind: string }[] }

const CELL = 64;

/** Egy vágány mintavételezett tengelye. A main szál, a worker és a Node-tesztek is ezt használják. */
export class TrackPath {
  readonly id: TrackId; readonly length: number; readonly data: TrackLineData;
  private n: number; private hash = new Map<number, number[]>();
  constructor(data: TrackLineData) {
    this.data = data; this.id = data.id; this.length = data.length; this.n = data.x.length;
    for (let i = 0; i < this.n; i += 8) {
      const k = this.key(data.x[i], data.y[i]);
      const l = this.hash.get(k); if (l) l.push(i); else this.hash.set(k, [i]);
    }
  }
  private key(x: number, y: number): number { return (Math.floor(x / CELL) + 1000) * 100000 + Math.floor(y / CELL) + 1000; }
  private sAt(i: number): number { return i >= this.n - 1 ? this.length : i * this.data.step; }

  /** Pont a vágányon; a végeken túl egyenesen folytatódik. */
  at(s: number, out?: TrackPoint): TrackPoint {
    const { x, y, h, cant, step } = this.data, n = this.n;
    const c = clamp(s, 0, this.length), i = Math.min(n - 2, Math.floor(c / step));
    const s0 = this.sAt(i), s1 = this.sAt(i + 1), t = (s - s0) / (s1 - s0), tc = clamp(t, 0, 1);
    const dx = x[i + 1] - x[i], dy = y[i + 1] - y[i], L = Math.hypot(dx, dy) || 1;
    const o = out ?? ({} as TrackPoint);
    o.x = x[i] + dx * t; o.y = y[i] + dy * t;
    o.h = h[i] + (h[i + 1] - h[i]) * t;
    o.cant = cant[i] + (cant[i + 1] - cant[i]) * tc;
    // simított irány: a szomszéd szakaszok irányának átmenete
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 2);
    const h0 = Math.atan2(y[i + 1] - y[a], x[i + 1] - x[a]), h1 = Math.atan2(y[b] - y[i], x[b] - x[i]);
    let dh = h1 - h0; if (dh > Math.PI) dh -= 2 * Math.PI; else if (dh < -Math.PI) dh += 2 * Math.PI;
    o.heading = h0 + dh * tc;
    o.grade = (h[i + 1] - h[i]) / L;
    return o;
  }
  /** görbület 1/m, + = balra ívelő (50 m-es húrból) */
  curvature(s: number, half = 12): number {
    const a = this.at(clamp(s - half, 0, this.length)), b = this.at(clamp(s + half, 0, this.length));
    let d = b.heading - a.heading; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
    return d / (2 * half);
  }
  speedAt(s: number): number {
    for (const g of this.data.speed) if (s < g[1]) return g[2];
    return this.data.speed[this.data.speed.length - 1][2];
  }
  /** Legközelebbi pont. maxDist-en túl null. */
  project(px: number, py: number, maxDist = 400): Projection | null {
    const { x, y } = this.data, R = Math.ceil(maxDist / CELL);
    const cx = Math.floor(px / CELL), cy = Math.floor(py / CELL);
    let best = (maxDist + 8) ** 2, bi = -1;
    for (let r = 0; r <= R; r++) {
      if (bi >= 0 && (r - 1) * CELL > Math.sqrt(best)) break;
      for (let gx = cx - r; gx <= cx + r; gx++) for (let gy = cy - r; gy <= cy + r; gy++) {
        if (Math.max(Math.abs(gx - cx), Math.abs(gy - cy)) !== r) continue;
        const l = this.hash.get((gx + 1000) * 100000 + gy + 1000); if (!l) continue;
        for (const i of l) { const d = (x[i] - px) ** 2 + (y[i] - py) ** 2; if (d < best) { best = d; bi = i; } }
      }
    }
    if (bi < 0) return null;
    let bd = Infinity, bs = 0, side = 1;
    for (let i = Math.max(0, bi - 9); i < Math.min(this.n - 1, bi + 9); i++) {
      const dx = x[i + 1] - x[i], dy = y[i + 1] - y[i], L2 = dx * dx + dy * dy || 1;
      const t = clamp(((px - x[i]) * dx + (py - y[i]) * dy) / L2, 0, 1);
      const qx = px - x[i] - dx * t, qy = py - y[i] - dy * t, d = qx * qx + qy * qy;
      if (d < bd) { bd = d; bs = this.sAt(i) + t * (this.sAt(i + 1) - this.sAt(i)); side = dx * qy - dy * qx > 0 ? -1 : 1; }
    }
    const dist = Math.sqrt(bd);
    return dist > maxDist ? null : { s: bs, d: dist * side, dist };
  }
  /**
   * Helyi keret three tengelyekkel: X = menetirány szerint jobbra, Y = fel, -Z = előre. Origó a sínkorona szintje + up.
   * A (dx, dy, dh) eltolás a keret origója (világ-koordináta), hogy Float32-ben is pontos maradjon.
   */
  frame(s: number, lateral = 0, up = 0, ox = 0, oy = 0, oh = 0, withGrade = false, m = new Matrix4()): Matrix4 {
    const p = this.at(s), c = Math.cos(p.heading), si = Math.sin(p.heading);
    const g = withGrade ? Math.atan(p.grade) : 0, cg = Math.cos(g), sg = Math.sin(g);
    const x = p.x + si * lateral - ox, y = p.y - c * lateral - oy, h = p.h + up - oh;
    // jobbra = (sin, -cos, 0) világban → three (sin, 0, cos); előre = (cos, sin, grade)
    m.set(si, -c * sg, -c * cg, x, 0, cg, -sg, h, c, si * sg, si * cg, -y, 0, 0, 0, 1);
    return m;
  }
}

/** Mellékvágány-lánc sűrű, vetíthető tengellyel; ugyanazokkal a metódusokkal, mint a fővágány. */
export interface Chain { index: number; data: ChainData; path: TrackPath }

/** A teljes hálózat: két fővágány + mellékvágányok. */
export class TrackNetwork {
  readonly out: TrackPath; readonly in: TrackPath;
  readonly aux: AuxTrackData[]; readonly switches: SwitchData[]; readonly crossings: CrossingData[];
  readonly chains: Chain[]; readonly turnouts: TurnoutData[]; readonly unders: UnderData[]; readonly beneath: TrackExtra['beneath'];
  private kmTab: Float32Array; private inTab: Float32Array;
  constructor(f: TrackFile & Partial<TrackExtra>) {
    this.chains = (f.chains ?? []).map((data, index) => ({ index, data, path: new TrackPath({ id: 'out', length: data.length, step: data.length / (data.x.length - 1), x: data.x, y: data.y, h: data.h, cant: new Array<number>(data.x.length).fill(0), speed: [[0, data.length, 20]], structures: [], stops: [] }) }));
    this.turnouts = f.turnouts ?? []; this.unders = f.unders ?? []; this.beneath = f.beneath ?? [];
    this.out = new TrackPath(f.tracks[0]); this.in = new TrackPath(f.tracks[1]);
    this.aux = f.aux; this.switches = f.switches; this.crossings = f.crossings;
    const tab = (from: TrackPath, to: TrackPath) => {
      const n = Math.ceil(from.length / 10) + 1, t = new Float32Array(n); let last = 0;
      for (let i = 0; i < n; i++) { const p = from.at(Math.min(from.length, i * 10)); last = to.project(p.x, p.y, 120)?.s ?? last; t[i] = last; }
      return t;
    };
    this.kmTab = tab(this.in, this.out); this.inTab = tab(this.out, this.in);
  }
  path(id: TrackId): TrackPath { return id === 'out' ? this.out : this.in; }
  /** bármely vágány s-e → km (a kifelé vágány s-e) */
  toKm(id: TrackId, s: number): number { return id === 'out' ? s : this.look(this.kmTab, s); }
  fromKm(id: TrackId, km: number): number { return id === 'out' ? km : this.look(this.inTab, km); }
  /**
   * A munkavezeték magassága a sínkorona felett (m) a kilométertengelyen. C: a fotókon a vezeték a 3,3 m magas kocsitető felett
   * kb. 2,3–2,4 m-rel fut; közúti átjárónál magasabb, a MÁV-híd alatt alacsonyabb.
   */
  contactHeight(km: number): number {
    let h = 5.65;
    for (const c of this.crossings) if (c.kind === 'road') { const d = Math.abs(c.km - km); if (d < 60) h = Math.max(h, 5.65 + 0.25 * (d < 12 ? 1 : (60 - d) / 48)); }
    const d = Math.abs(km - 1481); if (d < 110) h = Math.min(h, 5.2 + 0.45 * clamp((d - 20) / 90, 0, 1));
    return h;
  }
  private look(t: Float32Array, s: number): number {
    const f = clamp(s / 10, 0, t.length - 1.001), i = Math.floor(f);
    return t[i] + (t[i + 1] - t[i]) * (f - i);
  }
}
