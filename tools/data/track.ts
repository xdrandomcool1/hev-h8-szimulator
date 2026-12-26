// Pályaépítő: OSM-tengely → 1 m-es mintavételű vágánytengely, hossz-szelvény, mellékvágányok, kitérők, átjárók.
// ALAPVÁLTOZAT (1. mérföldkő). Gazdája a pálya-munkás; az elvárásokat a tests/track.test.ts rögzíti.
import type { AuxTrackData, CrossingData, OsmNode, OsmWay, Structure, SwitchData, TrackFile, TrackLineData } from '../../src/core/types.ts';

interface Input {
  centerlines: any; stations: any;
  osm: { nodes: OsmNode[]; ways: OsmWay[] };
  dem: (x: number, y: number) => number;
}
const STEP = 1;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

function resample(P: number[][], length: number): { x: number[]; y: number[] } {
  const x: number[] = [], y: number[] = [];
  let k = 0;
  const n = Math.floor(length / STEP);
  const at = (s: number) => {
    while (k < P.length - 2 && P[k + 1][1] < s) k++;
    const a = P[k], b = P[k + 1], t = Math.min(1, Math.max(0, (s - a[1]) / Math.max(1e-6, b[1] - a[1])));
    x.push(a[2] + (b[2] - a[2]) * t); y.push(a[3] + (b[3] - a[3]) * t);
  };
  for (let i = 0; i <= n; i++) at(i * STEP);
  if (length - n * STEP > 1e-6) at(length);
  return { x, y };
}
function box(a: number[], half: number, passes = 3): number[] {
  let v = a.slice();
  for (let p = 0; p < passes; p++) {
    const c = [0]; for (const q of v) c.push(c[c.length - 1] + q);
    v = v.map((_, i) => { const h = Math.min(half, i, v.length - 1 - i); return (c[i + h + 1] - c[i - h]) / (2 * h + 1); });
  }
  return v;
}
function limitGrade(h: number[], g: number): number[] {
  // a legközelebbi, g meredekséget nem sértő burkolók átlaga
  const up = h.slice(), dn = h.slice(), n = h.length;
  for (let i = 1; i < n; i++) { up[i] = Math.max(up[i], up[i - 1] - g); dn[i] = Math.min(dn[i], dn[i - 1] + g); }
  for (let i = n - 2; i >= 0; i--) { up[i] = Math.max(up[i], up[i + 1] - g); dn[i] = Math.min(dn[i], dn[i + 1] + g); }
  return up.map((v, i) => (v + dn[i]) / 2);
}

export function buildTrack(inp: Input): TrackFile {
  const { centerlines: C, stations: S, osm, dem } = inp;
  const mk = (id: 'out' | 'in', key: string, skey: string): TrackLineData => {
    const src = C[key], length = src.length_m as number;
    const { x, y } = resample(src.points, length);
    const sx = box(x, 3, 2), sy = box(y, 3, 2);
    const h = limitGrade(box(box(sx.map((_, i) => dem(sx[i], sy[i])), 120), 60), 0.034);
    const speed: [number, number, number][] = [];
    for (const g of src.segments) {
      const v = +(g.maxspeed ?? 60), last = speed[speed.length - 1];
      if (last && last[2] === v) last[1] = g.s1; else speed.push([g.s0, g.s1, v]);
    }
    const structures: Structure[] = src.segments.flatMap((g: any) => (['bridge', 'cutting', 'embankment'] as const).filter((k) => g[k]).map((kind) => ({ kind, s0: g.s0, s1: g.s1, osm: g.way })));
    return { id, length, step: STEP, x: sx.map(r3), y: sy.map(r3), h: h.map(r3), cant: h.map(() => 0), speed, structures, stops: S.stations.map((s: any) => s[skey].s_m) };
  };
  const out = mk('out', 'outbound_ors_to_godollo', 'outbound'), inb = mk('in', 'inbound_godollo_to_ors', 'inbound');
  const near = (x: number, y: number) => {
    let b = 1e18, bi = 0;
    for (let i = 0; i < out.x.length; i += 5) { const d = (out.x[i] - x) ** 2 + (out.y[i] - y) ** 2; if (d < b) { b = d; bi = i; } }
    return { i: bi, d: Math.sqrt(b) };
  };
  // a két vágány magassága legyen azonos egymás mellett
  inb.h = inb.x.map((_, i) => out.h[near(inb.x[i], inb.y[i]).i]);
  inb.h = box(inb.h, 6).map(r3);

  const main = new Set<number>([...C.outbound_ors_to_godollo.segments, ...C.inbound_godollo_to_ors.segments].map((g: any) => g.way));
  const rail = osm.ways.filter((w) => w.t.railway === 'light_rail' || w.t.railway === 'rail');
  const aux: AuxTrackData[] = rail.filter((w) => !main.has(w.i)).map((w) => {
    const x: number[] = [], y: number[] = [];
    for (let i = 0; i < w.p.length; i += 2) { x.push(w.p[i]); y.push(w.p[i + 1]); }
    return { osm: w.i, name: w.t.name, ref: w.t['railway:track_ref'], service: w.t.service, x, y, h: x.map((_, i) => { const q = near(x[i], y[i]); return r3(q.d < 60 ? out.h[q.i] : dem(x[i], y[i])); }), electrified: w.t.electrified === 'contact_line', nodes: w.n ?? [] };
  });
  const switches: SwitchData[] = osm.nodes.filter((n) => n.t.railway === 'switch').map((n) => ({ node: n.i, x: n.x, y: n.y, h: out.h[near(n.x, n.y).i], ways: rail.filter((w) => w.n?.includes(n.i)).map((w) => w.i) }));
  const crossings: CrossingData[] = osm.nodes.filter((n) => n.t.railway === 'level_crossing' || n.t.railway === 'crossing').map((n) => { const q = near(n.x, n.y); return { node: n.i, x: n.x, y: n.y, h: out.h[q.i], km: q.i, kind: n.t.railway === 'level_crossing' ? 'road' : 'foot', tags: n.t }; });
  return { version: 1, tracks: [out, inb], aux, switches, crossings };
}
