// Mozgó autók OSM-utakon: sávtartás, követés, íves kanyarodás, elsőbbség, jelzőlámpa, sorompó. A magasság az úthálózatból jön (hidak, aluljárók, átjárók).
// Parkoló autók: env/props.ts, azokat nem mozgatjuk. Sorompó: sim.crossing(). Jelzőlámpák képe: dyn/lights.ts.
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { headingToRotY } from '../../core/coords.ts';
import { hash, rng } from '../../core/rng.ts';
import type { CrossingData, OsmFile, OsmWay } from '../../core/types.ts';
import type { Simulation } from '../../sim/contract.ts';
import { getMaterial } from '../materials.ts';
import { CAR_KINDS, type CarKind, carFront, carGeometry, carLength, carLightGeometry, triangleCount } from '../mdl/cars.ts';
import { RoadNet } from '../../world/layers/env/roadnet.ts';
import { listChunks, type WorldContext } from '../../world/context.ts';
import { buildLights, type LightStop, TrafficLights } from './lights.ts';
import { type DynamicDef, type DynWorld, registerDynamics, shadowIn } from '../dynamic.ts';
import { HEV } from '../shared.ts';
import '../mat/life.ts';

export const CARS_VIEW_M = 240;
export const CAR_CAP = 72;
const LANE = 1.6, LANE_W = 3.25, STOP_BEFORE = 9.0, SLOW_BEFORE = 32;

const CAR_HW = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
const SPEED: Record<string, number> = { motorway: 22, trunk: 18, primary: 13.5, secondary: 12.5, tertiary: 11.5, unclassified: 10, residential: 8.5, living_street: 6.5, service: 5.5, motorway_link: 12, trunk_link: 11, primary_link: 10, secondary_link: 10, tertiary_link: 9 };
const PAINT = [0xdedede, 0xdedede, 0x141517, 0x141517, 0x6a6e72, 0x8d9194, 0x3a3d41, 0x7a1414, 0x14284e, 0x2a5488, 0xb8b4a8, 0x1a3a32, 0xa8a49a, 0x4a2a1c];

/** magasság; ha ismert az OSM-út és az út menti hely, onnan (híd, aluljáró), különben a terepből */
export interface HeightFn { (x: number, y: number, way?: number, s?: number): number }
export interface RoadWay {
  id: number; highway: string; oneway: boolean; pts: { x: number; y: number }[]; cum: number[]; length: number; speed: number; /** sávok száma a haladási irányban */ lanes?: number; /** jelzőlámpás megállási helyek */ stops?: LightStop[];
}
export interface RoadGraph { ways: RoadWay[]; byEnd: Map<string, { way: number; atStart: boolean }[]>; /** minden csúcs: melyik úton hol van */ at: Map<string, { way: number; s: number }[]> }
export interface Car {
  id: number; way: number; s: number; dir: 1 | -1; speed: number; cruise: number;
  x: number; y: number; h: number; heading: number; paint: number; kind?: CarKind; lane?: number; /** simított irány a kanyarokhoz */ yaw?: number;
  /** a következő út a csomópont után */ next?: Next | null; /** folyamatban lévő kanyar */ turn?: Turn | null; /** kerék elfordulása (rad), fékez-e, mióta áll ok nélkül */ roll?: number; brake?: number; wait?: number;
}
interface Next { way: number; dir: 1 | -1; s: number; dot: number }
interface Turn { p: number[]; len: number; u: number; to: Next; lane: number; h0: number; h1: number }

const endKey = (x: number, y: number): string => `${Math.round(x * 2)}|${Math.round(y * 2)}`;

function wayPts(w: OsmWay): { x: number; y: number }[] {
  const p: { x: number; y: number }[] = [];
  for (let i = 0; i < w.p.length; i += 2) {
    const x = w.p[i], y = w.p[i + 1], q = p[p.length - 1];
    if (!q || Math.hypot(x - q.x, y - q.y) > 0.4) p.push({ x, y });
  }
  return p;
}

export function buildRoadGraph(osm: OsmFile): RoadGraph {
  const ways: RoadWay[] = [], byEnd = new Map<string, { way: number; atStart: boolean }[]>(), at: RoadGraph['at'] = new Map();
  for (const w of osm.ways) {
    const hw = w.t.highway; if (!hw || !CAR_HW.has(hw) || w.t.area === 'yes' || w.p.length < 4) continue;
    if (w.t.service === 'parking_aisle' || w.t.service === 'driveway') continue;
    const pts = wayPts(w); if (pts.length < 2) continue;
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const length = cum[cum.length - 1]; if (length < 2) continue;
    const oneway = w.t.oneway === 'yes' || hw === 'motorway' || w.t.junction === 'roundabout';
    const maxs = parseFloat(w.t.maxspeed ?? ''); const speed = (maxs > 10 && maxs < 140 ? maxs / 3.6 : SPEED[hw] ?? 8) * 0.92;
    const idx = ways.length; const nl = parseInt(w.t.lanes ?? '', 10) || (oneway && /motorway|trunk|primary/.test(hw) ? 2 : oneway ? 1 : 2); ways.push({ id: w.i, highway: hw, oneway, pts, cum, length, speed, lanes: Math.max(1, oneway ? nl : Math.floor(nl / 2)) });
    const add = (x: number, y: number, atStart: boolean) => { const k = endKey(x, y), l = byEnd.get(k); const e = { way: idx, atStart }; if (l) l.push(e); else byEnd.set(k, [e]); };
    pts.forEach((p, i) => { const k = endKey(p.x, p.y), l = at.get(k); if (l) l.push({ way: idx, s: cum[i] }); else at.set(k, [{ way: idx, s: cum[i] }]); });
    add(pts[0].x, pts[0].y, true); add(pts[pts.length - 1].x, pts[pts.length - 1].y, false);
  }
  return { ways, byEnd, at };
}

export function pointOnWay(w: RoadWay, s: number): { x: number; y: number; tx: number; ty: number } {
  const t = Math.max(0, Math.min(w.length, s));
  let i = 1; while (i < w.cum.length - 1 && w.cum[i] < t) i++;
  const a = w.pts[i - 1], b = w.pts[i], L = (w.cum[i] - w.cum[i - 1]) || 1, u = (t - w.cum[i - 1]) / L;
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, tx: (b.x - a.x) / L, ty: (b.y - a.y) / L };
}

function poseCar(c: Car, g: RoadGraph, heightAt: HeightFn): void {
  // az út törésein a tengely és az irány 3 m-en simítva, különben a sávhely ugrana
  const w = g.ways[c.way], q = pointOnWay(w, c.s), a = pointOnWay(w, c.s - 3), b = pointOnWay(w, c.s + 3), L = Math.hypot(b.x - a.x, b.y - a.y), dir = c.dir, tx = ((L > 0.5 ? (b.x - a.x) / L : q.tx)) * dir, ty = ((L > 0.5 ? (b.y - a.y) / L : q.ty)) * dir, m = Math.min(1, Math.min(c.s, w.length - c.s) / 3) * 0.5, p = { x: q.x * (1 - m) + ((a.x + b.x) / 2) * m, y: q.y * (1 - m) + ((a.y + b.y) / 2) * m };
  const rx = ty, ry = -tx; // jobb oldal
  const n = w.lanes ?? 1, l = Math.min(n - 1, c.lane ?? 0), off = w.oneway ? ((n - 1) / 2 - l) * LANE_W : (n === 1 ? LANE : LANE_W * (n - l - 0.5)); // a 0. sáv a jobb szélső
  c.x = p.x + rx * off; c.y = p.y + ry * off; c.h = heightAt(c.x, c.y, w.id, c.s); c.heading = Math.atan2(ty, tx);
}
const lenOf = (c: Car): number => carLength(c.kind ?? 'sedan');

function makeCar(graph: RoadGraph, way: number, heightAt: HeightFn, salt: number): Car {
  const w = graph.ways[way], r = rng(hash(w.id, 'auto', salt));
  const dir: 1 | -1 = w.oneway || r() < 0.5 ? 1 : -1;
  const s = 6 + r() * Math.max(1, w.length - 12);
  const c: Car = { id: w.id, way, s, dir, speed: w.speed, cruise: w.speed, x: 0, y: 0, h: 0, heading: 0, paint: PAINT[Math.floor(r() * PAINT.length)] };
  poseCar(c, graph, heightAt); return c;
}

/** Csak a pálya közelében, hash-sorrendben: különben a sapka az OSM-lista elején betelik. */
export function spawnCars(graph: RoadGraph, heightAt: HeightFn, near?: (x: number, y: number) => boolean, crossings?: { x: number; y: number; kind: string; way?: number }[]): Car[] {
  const cand: number[] = [];
  for (let i = 0; i < graph.ways.length; i++) {
    const w = graph.ways[i], mid = pointOnWay(w, w.length * 0.5); if (w.length < 18) continue;
    if (near && !near(mid.x, mid.y)) continue;
    const r = rng(hash(w.id, 'auto'));
    if (w.highway === 'service' && r() > 0.28) continue;
    if (r() > 0.55) continue;
    cand.push(i);
  }
  cand.sort((a, b) => hash(graph.ways[a].id, 'sor') - hash(graph.ways[b].id, 'sor'));
  const cars: Car[] = [];
  if (crossings) {
    for (const x of crossings) {
      if (x.kind !== 'road' || cars.length >= CAR_CAP) continue;
      if (cars.some((c) => Math.hypot(c.x - x.x, c.y - x.y) < 70)) continue;
      let best = -1, bd = 50;
      for (let i = 0; i < graph.ways.length; i++) {
        if (x.way && graph.ways[i].id !== x.way) continue;
        const w = graph.ways[i];
        for (let s = 0; s <= w.length; s += 4) { const p = pointOnWay(w, s), d = Math.hypot(p.x - x.x, p.y - x.y); if (d < bd) { bd = d; best = i; } }
      }
      if (best < 0) {
        for (let i = 0; i < graph.ways.length; i++) { const w = graph.ways[i]; for (let s = 0; s <= w.length; s += 6) { const p = pointOnWay(w, s), d = Math.hypot(p.x - x.x, p.y - x.y); if (d < bd) { bd = d; best = i; } } }
      }
      if (best < 0) continue;
      const c = makeCar(graph, best, heightAt, x.way ?? 1);
      const w = graph.ways[best]; let bs = 0, bdd = 1e9;
      for (let s = 0; s <= w.length; s += 1) { const p = pointOnWay(w, s), d = Math.hypot(p.x - x.x, p.y - x.y); if (d < bdd) { bdd = d; bs = s; } }
      c.dir = bs < w.length / 2 ? -1 : 1; c.s = c.dir < 0 ? Math.min(w.length - 1, bs + 16) : Math.max(1, bs - 16);
      poseCar(c, graph, heightAt); cars.push(c);
    }
  }
  for (const i of cand) { if (cars.length >= CAR_CAP) break; cars.push(makeCar(graph, i, heightAt, 0)); }
  return cars;
}

export function nearTrack(net: { out: { project(x: number, y: number, max?: number): { dist: number } | null }; in: { project(x: number, y: number, max?: number): { dist: number } | null } }, maxDist = 160): (x: number, y: number) => boolean {
  return (x, y) => {
    const a = net.out.project(x, y, maxDist), b = net.in.project(x, y, maxDist);
    return !!((a && a.dist <= maxDist) || (b && b.dist <= maxDist));
  };
}

/** Hogyan tovább az út végén: többnyire egyenesen, a főbb út felé; olyan útra is, amely a csomóponton csak áthalad. null: zsákutca */
function pickNext(g: RoadGraph, c: Car): Next | null {
  const w = g.ways[c.way], end = c.dir > 0 ? w.pts[w.pts.length - 1] : w.pts[0], p = pointOnWay(w, c.dir > 0 ? w.length : 0), hx = p.tx * c.dir, hy = p.ty * c.dir, opts: { n: Next; k: number }[] = [];
  for (const e of g.at.get(endKey(end.x, end.y)) ?? []) { if (e.way === c.way) continue; const q = g.ways[e.way]; for (const dir of [1, -1] as const) { if (q.oneway && dir < 0) continue; if ((dir > 0 ? q.length - e.s : e.s) < 3) continue; const t = pointOnWay(q, e.s + dir * 0.5), dot = t.tx * dir * hx + t.ty * dir * hy; if (dot < -0.8) continue; opts.push({ n: { way: e.way, dir, s: e.s, dot }, k: Math.max(0.02, dot + 0.55) ** 2 * (0.4 + q.speed / 14) * (q.highway === 'service' ? 0.12 : 1) }); } }
  if (!opts.length) return null; const r = rng(hash(c.id, c.way, c.dir, Math.round(end.x))); let t = r() * opts.reduce((m, q) => m + q.k, 0); for (const q of opts) if ((t -= q.k) <= 0) return q.n; return opts[0].n;
}
/** a kanyar kezdete és vége ennyire van a csomóponttól */
const reach = (w: RoadWay, room: number): number => Math.min(room * 0.45, /primary|secondary|trunk/.test(w.highway) ? 9 : 6.5);
/** Kanyar: harmadfokú ív a mostani sávból a következő út sávjába; zsákutcában megfordulás. */
function startTurn(g: RoadGraph, c: Car, h: HeightFn): void {
  const w = g.ways[c.way], n: Next = c.next ?? { way: c.way, dir: -c.dir as 1 | -1, s: c.dir > 0 ? w.length : 0, dot: -1 }, q = g.ways[n.way], lane = Math.min(c.lane ?? 0, (q.lanes ?? 1) - 1), room = n.dir > 0 ? q.length - n.s : n.s, e: Car = { ...c, way: n.way, dir: n.dir, s: n.s + n.dir * Math.max(0.3, reach(q, room)), lane, turn: null }; poseCar(e, g, h);
  const L = Math.hypot(e.x - c.x, e.y - c.y), k = n.dot < -0.7 ? Math.max(5, L) : L * (n.dot > 0.8 ? 0.34 : 0.42), a = c.heading, b = e.heading, p = [c.x, c.y, c.x + Math.cos(a) * k, c.y + Math.sin(a) * k, e.x - Math.cos(b) * k, e.y - Math.sin(b) * k, e.x, e.y]; let len = 0, px = c.x, py = c.y; for (let i = 1; i <= 8; i++) { const [x, y] = bez(p, i / 8); len += Math.hypot(x - px, y - py); px = x; py = y; }
  c.turn = { p, len: Math.max(0.5, len), u: 0, to: { ...n, s: e.s }, lane, h0: c.h, h1: e.h };
}
function bez(p: number[], t: number): [number, number, number, number] { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t, f = 3 * u * u, g = 6 * u * t, h = 3 * t * t; return [p[0] * a + p[2] * b + p[4] * c + p[6] * d, p[1] * a + p[3] * b + p[5] * c + p[7] * d, (p[2] - p[0]) * f + (p[4] - p[2]) * g + (p[6] - p[4]) * h, (p[3] - p[1]) * f + (p[5] - p[3]) * g + (p[7] - p[5]) * h]; }

export interface CrossGate { node: number; x: number; y: number; closed: boolean }

export function crossingGates(crossings: CrossingData[], sim: Simulation): CrossGate[] {
  const g: CrossGate[] = [];
  for (const c of crossings) {
    if (c.kind !== 'road') continue;
    const st = sim.crossing(c.node); g.push({ node: c.node, x: c.x, y: c.y, closed: st.warning || st.barrier > 0.04 });
  }
  return g;
}

function gateAhead(c: Car, gates: CrossGate[]): { dist: number; closed: boolean } | null {
  let best: { dist: number; closed: boolean } | null = null;
  const fx = Math.cos(c.heading), fy = Math.sin(c.heading);
  for (const q of gates) {
    const dx = q.x - c.x, dy = q.y - c.y, dist = Math.hypot(dx, dy); if (dist > 40) continue;
    const ahead = dx * fx + dy * fy; if (ahead < -3 || Math.abs(dx * fy - dy * fx) > 7) continue;
    if (!best || dist < best.dist) best = { dist, closed: q.closed };
  }
  return best;
}

export function stepCars(cars: Car[], graph: RoadGraph, gates: CrossGate[], heightAt: HeightFn, dt: number): void {
  // szomszédok 32 m-es rácsban
  const cell = new Map<number, Car[]>(), key = (x: number, y: number) => (Math.floor(x / 32) + 2048) * 8192 + Math.floor(y / 32) + 2048; for (const c of cars) { const k = key(c.x, c.y), l = cell.get(k); if (l) l.push(c); else cell.set(k, [c]); }
  for (const c of cars) {
    const fx = Math.cos(c.heading), fy = Math.sin(c.heading), half = lenOf(c) / 2, wy = graph.ways[c.way], toEnd = c.turn ? 1e9 : c.dir > 0 ? wy.length - c.s : c.s, d0 = reach(wy, wy.length), rank = wy.speed;
    let want = c.cruise, free = 40, held = false; const limit = (dist: number, v = 0, a = 2.4) => { want = Math.min(want, dist <= 0.15 ? v : Math.sqrt(v * v + 2 * a * dist)); };
    // követés és akadály: aki előttünk van, ahhoz igazodunk; keresztező autónál a kisebb rangú út (egyezésnél a nagyobb sorszám) vár
    const cx = Math.floor(c.x / 32), cy = Math.floor(c.y / 32); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of cell.get((cx + i + 2048) * 8192 + cy + j + 2048) ?? NONE) {
      if (q === c) continue; const dx = q.x - c.x, dy = q.y - c.y, f = dx * fx + dy * fy; if (f < 0 || f > 34) continue; const l = Math.abs(dx * fy - dy * fx), dot = Math.cos(q.heading - c.heading), ql = lenOf(q) / 2;
      if (dot > 0.6 ? l < 1.7 : dot > -0.45 && l < 1.5 + ql * 0.8 && f < 15 && (c.wait ?? 0) < 9 && !(rank > graph.ways[q.way].speed + 0.5 && f > half + 3) && !(q.id > c.id && Math.abs(rank - graph.ways[q.way].speed) < 0.5 && f > half + 2.4)) { const gap = f - half - (dot > 0.6 ? ql : 1.1); if (gap < free) free = gap; if (dot > 0.6) want = Math.min(want, Math.max(0, q.speed + (gap - 2.2 - q.speed * 0.7) * 0.7)); limit(Math.max(0, gap - 2.2), dot > 0.6 ? q.speed * 0.9 : 0, 3.4); }
    }
    // csomópont: lassítás a kanyar élessége szerint, alárendelt útról elsőbbségadás
    if (toEnd < 60) {
      if (c.next === undefined) c.next = pickNext(graph, c); const n = c.next, v = !n ? 2.2 : n.dot > 0.94 ? c.cruise : n.dot > 0.6 ? 8 : 4.6; limit(Math.max(0, toEnd - d0), v);
      if (n && toEnd < d0 + 14 && graph.ways[n.way].speed > rank + 0.5 && (c.wait ?? 0) < 14) { const e = pointOnWay(wy, c.dir > 0 ? wy.length : 0); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of cell.get(key(e.x + i * 32, e.y + j * 32)) ?? NONE) { if (q === c || graph.ways[q.way].speed <= rank + 0.5 || q.speed < 1) continue; const dx = e.x - q.x, dy = e.y - q.y, d = Math.hypot(dx, dy); if (d < 30 && (dx * Math.cos(q.heading) + dy * Math.sin(q.heading)) / (d || 1) > 0.75) { limit(Math.max(0, toEnd - d0 - 0.6)); held = true; } } }
    }
    // jelzőlámpa
    if (!c.turn) for (const q of wy.stops ?? NOSTOP) { if (q.dir !== c.dir) continue; const d = (q.s - c.s) * c.dir - half; if (d < -0.8 || d > 48) continue; const st = q.group.state(q.axis); if (st === 'green' || (st === 'yellow' && d < (c.speed * c.speed) / 7)) continue; limit(Math.max(0, d - 0.4)); held = true; }
    // vasúti átjáró: zárásnál megáll; aki már bent van, kihajt; és nem hajt be, ha a túloldalon nincs hely
    const gate = gateAhead(c, gates), stop = STOP_BEFORE + Math.max(0, half - 2.3); if (gate && gate.dist > 6.2 + Math.max(0, half - 2.3) && (gate.closed || (free < gate.dist + 9 && c.speed < 6 && gate.dist < 16))) { held = true; if (gate.dist < stop + 1.2) want = 0; else if (gate.dist < SLOW_BEFORE + half) limit(gate.dist - stop); }
    const v0 = c.speed; if (c.speed < want) c.speed = Math.min(want, c.speed + (half > 3 ? 1.3 : 2.3) * dt); else c.speed = Math.max(want, c.speed - 8.5 * dt); c.brake = c.speed < v0 - 0.4 * dt || c.speed < 0.2 ? 1 : 0; c.wait = c.speed < 0.3 && !held ? (c.wait ?? 0) + dt : c.wait && c.speed > 3 ? 0 : (c.wait ?? 0);
    const step = c.speed * dt; c.roll = ((c.roll ?? 0) + step / 0.33) % (Math.PI * 2);
    if (c.turn) { const t = c.turn; t.u += step / t.len; if (t.u >= 1) { const nw = graph.ways[t.to.way]; c.way = t.to.way; c.dir = t.to.dir; c.s = t.to.s + t.to.dir * (t.u - 1) * t.len; c.lane = t.lane; c.turn = null; c.next = undefined; c.cruise = nw.speed * (0.88 + 0.24 * ((c.id % 97) / 97)) * (half > 3 ? 0.82 : 1); poseCar(c, graph, heightAt); } else { const [x, y, tx, ty] = bez(t.p, t.u); c.x = x; c.y = y; c.h = t.h0 + (t.h1 - t.h0) * t.u; c.heading = Math.atan2(ty, tx); } }
    else { c.s += c.dir * step; if (dt > 0 && toEnd - step < d0) { if (c.next === undefined) c.next = pickNext(graph, c); if (!c.next && wy.oneway) { c.s = -1; continue; } c.s = Math.max(0, Math.min(wy.length, c.s)); poseCar(c, graph, heightAt); startTurn(graph, c, heightAt); } else poseCar(c, graph, heightAt); }
    if (c.yaw !== undefined) { let d = c.heading - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += d * Math.min(1, dt * (2 + c.speed * 1.1)); }
  }
}
const NONE: Car[] = [], NOSTOP: LightStop[] = [];

const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(1, 1, 1), _c = new Color(), UP = new Vector3(0, 1, 0);
async function loadOsm(): Promise<OsmFile | null> {
  if (typeof document === 'undefined') return null;
  try { const r = await fetch(new URL('data/osm.json', document.baseURI)); if (!r.ok) return null; return await r.json() as OsmFile; }
  catch { return null; }
}
/** napszaki forgalom 0,12 (éjjel) … 1 (csúcs) */
export const roadDemand = (t: number): number => { const h = (t / 3600) % 24, g = (c: number, w: number) => Math.exp(-(((h - c) / w) ** 2)); return Math.min(1, 0.12 + 0.88 * g(7.8, 1.9) + 0.62 * g(12.5, 3.4) + 0.95 * g(17, 2.4)); };
const NEAR = 720, FAR = 900, MAX = 120, PER = 60;
/** Autók a kamera körül: távol születnek és tűnnek el, így a sűrűség mindenhol egyforma. */
export class RoadTraffic {
  readonly cars: Car[] = []; private g: RoadGraph; private h: HeightFn; private n = 1; private mid: { x: number; y: number; r: number }[]; private cand: { i: number; w: number }[] = []; private at = { x: 1e9, y: 1e9 }; private total = 0;
  private drawn: (x: number, y: number) => boolean;
  constructor(g: RoadGraph, h: HeightFn, /** kirajzolt világdarabon van-e: azon kívül nincs útburkolat, autó se legyen */ drawn: (x: number, y: number) => boolean = () => true) { this.g = g; this.h = h; this.drawn = drawn; this.mid = g.ways.map((w) => ({ ...pointOnWay(w, w.length / 2), r: w.length / 2 })); }
  way(c: Car): RoadWay { return this.g.ways[c.way]; }
  private weight(w: RoadWay): number { return w.length * (w.lanes ?? 1) * (/motorway|trunk|primary/.test(w.highway) ? 3 : /secondary/.test(w.highway) ? 2.6 : /tertiary/.test(w.highway) ? 1.6 : w.highway === 'service' ? 0.12 : 0.4); }
  update(x: number, y: number, demand: number, gates: CrossGate[], dt: number): void {
    const fresh = Math.hypot(x - this.at.x, y - this.at.y); if (fresh > 60) { this.at = { x, y }; this.cand = []; this.total = 0; for (let i = 0; i < this.mid.length; i++) if (Math.hypot(this.mid[i].x - x, this.mid[i].y - y) < NEAR + this.mid[i].r) { const w = this.weight(this.g.ways[i]); this.cand.push({ i, w }); this.total += w; } }
    for (let i = this.cars.length - 1; i >= 0; i--) { const c = this.cars[i]; if (c.s < 0 || Math.hypot(c.x - x, c.y - y) > FAR || !this.drawn(c.x, c.y)) this.cars.splice(i, 1); }
    const want = Math.min(MAX, Math.round((this.total / 170) * demand)), init = fresh > 1500 || !this.cars.length; for (let t = 0; t < (init ? 900 : 5) && this.cars.length < want; t++) this.spawn(x, y, init ? 0 : NEAR * 0.62);
    if (dt > 0) stepCars(this.cars, this.g, gates, this.h, dt);
  }
  private spawn(x: number, y: number, min: number): void {
    const r = rng(hash('forgalom', this.n++)); let t = r() * this.total, k = this.cand[0]?.i ?? -1; for (const c of this.cand) if ((t -= c.w) <= 0) { k = c.i; break; } if (k < 0) return; const w = this.g.ways[k], u = r(); if (w.length < 18) return; const kind: CarKind = u < 0.3 ? 'hatch' : u < 0.5 ? 'sedan' : u < 0.68 ? 'wagon' : u < 0.85 ? 'suv' : u < 0.94 ? 'van' : u < 0.97 ? 'truck' : /primary|secondary|tertiary|trunk/.test(w.highway) ? 'bus' : 'hatch';
    const s = 3 + r() * Math.max(0.1, w.length - 6), dir: 1 | -1 = w.oneway || r() < 0.5 ? 1 : -1, c: Car = { id: this.n, way: k, s, dir, speed: w.speed * 0.9, cruise: w.speed * (0.88 + 0.24 * r()), x: 0, y: 0, h: 0, heading: 0, paint: kind === 'bus' ? (r() < 0.6 ? 0x0a5fa8 : 0xd9a400) : kind === 'truck' ? 0xb9bcc0 : PAINT[Math.floor(r() * PAINT.length)], kind, lane: Math.floor(r() * (w.lanes ?? 1)) };
    poseCar(c, this.g, this.h); c.yaw = c.heading; const d = Math.hypot(c.x - x, c.y - y); if (d < min || d > NEAR + 60 || !this.drawn(c.x, c.y) || this.cars.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < 11)) return; this.cars.push(c);
  }
}
/** Az autók magassága: az út saját magassági vonala (híd, aluljáró), átjáróban a sínkorona síkja. */
export function roadHeights(net: RoadNet, ground: HeightFn): HeightFn {
  const by = new Map(net.roads.map((r) => [r.way.i, r]));
  return (x, y, way, s) => {
    const r = way === undefined ? undefined : by.get(way); if (!r || s === undefined) return ground(x, y) + 0.05;
    const n = r.s.length, t = Math.max(0, Math.min(r.s[n - 1], s)); let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (r.s[m] <= t) a = m; else b = m; } const u = (t - r.s[a]) / (r.s[b] - r.s[a] || 1), h = r.h[a] + (r.h[b] - r.h[a]) * u;
    if (r.bridge) return h + 0.045; const cx = r.x[a] + (r.x[b] - r.x[a]) * u, cy = r.y[a] + (r.y[b] - r.y[a]) * u; return net.base(x, y) + (h - net.base(cx, cy)) + (net.ramp(x, y) ? 0.012 + 0.035 * Math.min(1, Math.max(0, net.track(x, y) - 2) / 3) : 0.045);
  };
}
/** Fénycsóva az autó előtt az úton (0..1 × 0..1 UV, a hossz a haladás iránya). */
function beamGeometry(): BufferGeometry { const g = new BufferGeometry(), L = 17, W = 3.6, n = 6, p: number[] = [], u: number[] = [], ix: number[] = []; for (let i = 0; i <= n; i++) for (const s of [0, 1]) { p.push((s - 0.5) * 2 * W, 0.07, -(i / n) * L); u.push(s, i / n); } for (let i = 0; i < n; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(u), 2)); g.setIndex(ix); return g; }

/** eddig részletes modell és árnyék (a második árnyékfokozat 70 m-ig ér) */
const LOD = 72;
interface Set3 { body: InstancedMesh; roll: InstancedBufferAttribute | null }
export function carDynamics(w: DynWorld): DynamicDef[] {
  let traffic: RoadTraffic | null = null, lights: TrafficLights | null = null, heights: HeightFn = (x, y) => w.ground.heightAt(x, y);
  return [{
    id: 'elet-autok', x: 0, y: 0, h: 0, radius: 1e9,
    build: () => {
      const g = new Group(), near = {} as Record<CarKind, Set3>, far = {} as Record<CarKind, Set3>, lamp = {} as Record<CarKind, InstancedMesh>, mk = (geo: BufferGeometry, m: string, n: number, shadow: boolean) => { const q = new InstancedMesh(geo, getMaterial(m), n); q.instanceMatrix.setUsage(DynamicDrawUsage); q.frustumCulled = false; q.castShadow = shadow; q.receiveShadow = shadow; q.count = 0; g.add(q); return q; };
      for (const k of CAR_KINDS) for (const [set, lod] of [[near, 0], [far, 1]] as const) { const geo = carGeometry(k, lod), roll = new InstancedBufferAttribute(new Float32Array(PER), 1); roll.setUsage(DynamicDrawUsage); geo.setAttribute('aRoll', roll); const body = mk(geo, 'life_car_roll', PER, !lod); body.receiveShadow = true; body.setColorAt(0, _c.setHex(0xffffff)); shadowIn(body, 1, 2); set[k] = { body, roll }; }
      for (const k of CAR_KINDS) { lamp[k] = mk(carLightGeometry(k), 'life_carlight', PER, false); lamp[k].setColorAt(0, _c.setHex(0xffffff)); } const beam = mk(beamGeometry(), 'life_beam', MAX, false); beam.renderOrder = 6; g.userData = { near, far, lamp, beam };
      void loadOsm().then((osm) => { if (!osm) return; const graph = buildRoadGraph(osm), ground = (x: number, y: number) => w.ground.heightAt(x, y), dTrack = (x: number, y: number, max = 60) => Math.min(w.net.out.project(x, y, max)?.dist ?? 999, w.net.in.project(x, y, max)?.dist ?? 999), roads = new RoadNet({ world: { track: w.net, ground: w.ground, osm: { file: osm } } as unknown as WorldContext, dTrack }); heights = roadHeights(roads, ground); lights = new TrafficLights(buildLights(osm, graph, roads, w.net), heights); g.add(lights.group); const tiles = new Set(listChunks(w.net).filter((c) => c.kind === 'area').map((c) => `${Math.round(c.x0! / 500)}|${Math.round(c.y0! / 500)}`)); traffic = new RoadTraffic(graph, heights, (x, y) => tiles.has(`${Math.floor(x / 500)}|${Math.floor(y / 500)}`)); }); return g;
    },
    update: (o, { dt, sim }) => {
      if (!traffic || !w.eye) return; const r = o.parent!, ox = -r.position.x, oh = -r.position.y, oz = -r.position.z, eye = w.eye; o.position.set(ox, oh, oz); const gates = crossingGates(w.net.crossings, sim); lights?.step(dt, gates); traffic.update(eye.x, -eye.z, roadDemand(sim.time), gates, dt); lights?.draw(eye.x, -eye.z, sim.time, ox, oh, oz);
      const { near, far, lamp, beam } = o.userData as { near: Record<CarKind, Set3>; far: Record<CarKind, Set3>; lamp: Record<CarKind, InstancedMesh>; beam: InstancedMesh }, n = {} as Record<CarKind, number>, f = {} as Record<CarKind, number>, a = {} as Record<CarKind, number>, night = HEV.hevNight.value > 0.05; for (const k of CAR_KINDS) n[k] = f[k] = a[k] = 0; let nb = 0;
      for (const c of traffic.cars) {
        const k = c.kind ?? 'sedan', close = Math.hypot(c.x - eye.x, c.y + eye.z) < LOD * (k === 'bus' || k === 'truck' ? 1.4 : 1), cnt = close ? n : f, i = cnt[k]; if (i >= PER || a[k] >= PER) continue; cnt[k]++; const set = (close ? near : far)[k], L = carLength(k) * 0.3, fx = Math.cos(c.yaw!), fy = Math.sin(c.yaw!); let pitch = 0, h = c.h;
        if (!c.turn) { const wy = traffic.way(c), s = (d: number) => Math.max(0, Math.min(wy.length, c.s + c.dir * d)), p = heights(c.x + fx * L, c.y + fy * L, wy.id, s(L)), q = heights(c.x - fx * L, c.y - fy * L, wy.id, s(-L)); pitch = Math.max(-0.14, Math.min(0.14, Math.atan2(p - q, 2 * L))); h = (p + q) / 2; }
        _q.setFromAxisAngle(UP, headingToRotY(c.yaw!)).multiply(_q2.setFromAxisAngle(XA, pitch)); _p.set(c.x - ox, h - oh, -c.y - oz); _m.compose(_p, _q, _s); set.body.setMatrixAt(i, _m); set.body.setColorAt(i, _c.setHex(c.paint)); set.roll!.setX(i, -(c.roll ?? 0)); const l = a[k]++; lamp[k].setMatrixAt(l, _m); lamp[k].setColorAt(l, _c.setRGB(1, c.brake ? 1 : 0.35, 1)); if (night && nb < MAX) { _p.x += fx * (carFront(k) - 0.2); _p.z -= fy * (carFront(k) - 0.2); beam.setMatrixAt(nb++, _m.compose(_p, _q, _s)); }
      }
      const done = (q: InstancedMesh, k: number) => { q.count = k; q.visible = k > 0; if (!k) return; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; };
      for (const k of CAR_KINDS) { done(near[k].body, n[k]); done(far[k].body, f[k]); near[k].roll!.needsUpdate = far[k].roll!.needsUpdate = true; done(lamp[k], a[k]); } done(beam, nb);
    },
    dispose: (o) => { o.traverse((q) => (q as InstancedMesh).geometry?.dispose()); },
  }];
}
const _q2 = new Quaternion(), XA = new Vector3(1, 0, 0);
export function carTriangleCount(): number { return triangleCount(carGeometry()); }

registerDynamics(carDynamics);
