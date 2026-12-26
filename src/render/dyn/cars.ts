// Mozgó autók OSM-utakon. Parkoló autók: env/props.ts, azokat nem mozgatjuk. Sorompó: sim.crossing().
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { headingToRotY } from '../../core/coords.ts';
import { hash, rng } from '../../core/rng.ts';
import type { CrossingData, OsmFile, OsmWay } from '../../core/types.ts';
import type { Simulation } from '../../sim/contract.ts';
import { getMaterial } from '../materials.ts';
import { CAR_KINDS, type CarKind, carFront, carGeometry, carLength, carLightGeometry, triangleCount } from '../mdl/life.ts';
import { type DynamicDef, type DynWorld, registerDynamics } from '../dynamic.ts';
import { HEV } from '../shared.ts';
import '../mat/life.ts';

export const CARS_VIEW_M = 240;
export const CAR_CAP = 72;
const LANE = 1.6, LANE_W = 3.25, STOP_BEFORE = 9.0, SLOW_BEFORE = 32;

const CAR_HW = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
const SPEED: Record<string, number> = { motorway: 22, trunk: 18, primary: 13.5, secondary: 12.5, tertiary: 11.5, unclassified: 10, residential: 8.5, living_street: 6.5, service: 5.5, motorway_link: 12, trunk_link: 11, primary_link: 10, secondary_link: 10, tertiary_link: 9 };
const PAINT = [0xdedede, 0xdedede, 0x141517, 0x141517, 0x6a6e72, 0x8d9194, 0x3a3d41, 0x7a1414, 0x14284e, 0x2a5488, 0xb8b4a8, 0x1a3a32, 0xa8a49a, 0x4a2a1c];

export interface HeightFn { (x: number, y: number): number }
export interface RoadWay {
  id: number; highway: string; oneway: boolean; pts: { x: number; y: number }[]; cum: number[]; length: number; speed: number; /** sávok száma a haladási irányban */ lanes?: number;
}
export interface RoadGraph { ways: RoadWay[]; byEnd: Map<string, { way: number; atStart: boolean }[]> }
export interface Car {
  id: number; way: number; s: number; dir: 1 | -1; speed: number; cruise: number;
  x: number; y: number; h: number; heading: number; paint: number; kind?: CarKind; lane?: number; /** simított irány a kanyarokhoz */ yaw?: number;
}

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
  const ways: RoadWay[] = [], byEnd = new Map<string, { way: number; atStart: boolean }[]>();
  for (const w of osm.ways) {
    const hw = w.t.highway; if (!hw || !CAR_HW.has(hw) || w.t.area === 'yes' || w.p.length < 4) continue;
    if (w.t.service === 'parking_aisle' || w.t.service === 'driveway') continue;
    const pts = wayPts(w); if (pts.length < 2) continue;
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const length = cum[cum.length - 1]; if (length < 18) continue;
    const oneway = w.t.oneway === 'yes' || hw === 'motorway' || w.t.junction === 'roundabout';
    const maxs = parseFloat(w.t.maxspeed ?? ''); const speed = (maxs > 10 && maxs < 140 ? maxs / 3.6 : SPEED[hw] ?? 8) * 0.92;
    const idx = ways.length; const nl = parseInt(w.t.lanes ?? '', 10) || (oneway && /motorway|trunk|primary/.test(hw) ? 2 : oneway ? 1 : 2); ways.push({ id: w.i, highway: hw, oneway, pts, cum, length, speed, lanes: Math.max(1, oneway ? nl : Math.floor(nl / 2)) });
    const add = (x: number, y: number, atStart: boolean) => { const k = endKey(x, y), l = byEnd.get(k); const e = { way: idx, atStart }; if (l) l.push(e); else byEnd.set(k, [e]); };
    add(pts[0].x, pts[0].y, true); add(pts[pts.length - 1].x, pts[pts.length - 1].y, false);
  }
  return { ways, byEnd };
}

export function pointOnWay(w: RoadWay, s: number): { x: number; y: number; tx: number; ty: number } {
  const t = Math.max(0, Math.min(w.length, s));
  let i = 1; while (i < w.cum.length - 1 && w.cum[i] < t) i++;
  const a = w.pts[i - 1], b = w.pts[i], L = (w.cum[i] - w.cum[i - 1]) || 1, u = (t - w.cum[i - 1]) / L;
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, tx: (b.x - a.x) / L, ty: (b.y - a.y) / L };
}

function poseCar(c: Car, g: RoadGraph, heightAt: HeightFn): void {
  const w = g.ways[c.way], p = pointOnWay(w, c.s), dir = c.dir, tx = p.tx * dir, ty = p.ty * dir;
  const rx = ty, ry = -tx; // jobb oldal
  const n = w.lanes ?? 1, l = Math.min(n - 1, c.lane ?? 0), off = w.oneway ? ((n - 1) / 2 - l) * LANE_W : (n === 1 ? LANE : LANE_W * (n - l - 0.5)); // a 0. sáv a jobb szélső
  c.x = p.x + rx * off; c.y = p.y + ry * off; c.h = heightAt(c.x, c.y) + 0.04; c.heading = Math.atan2(ty, tx);
}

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
    const w = graph.ways[i], mid = pointOnWay(w, w.length * 0.5);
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

/** Kereszteződésben többnyire egyenesen, a főbb út felé megy tovább; zsákutcánál megfordul. */
function pickNext(g: RoadGraph, c: Car): void {
  const w = g.ways[c.way], end = c.dir > 0 ? w.pts[w.pts.length - 1] : w.pts[0], p = pointOnWay(w, c.dir > 0 ? w.length : 0), hx = p.tx * c.dir, hy = p.ty * c.dir;
  const opts = (g.byEnd.get(endKey(end.x, end.y)) ?? []).filter((e) => e.way !== c.way && !(g.ways[e.way].oneway && !e.atStart)).map((e) => { const q = pointOnWay(g.ways[e.way], e.atStart ? 0 : g.ways[e.way].length), k = e.atStart ? 1 : -1, dot = q.tx * k * hx + q.ty * k * hy; return { e, k: Math.max(0.02, dot + 0.55) ** 2 * (0.4 + g.ways[e.way].speed / 14) * (g.ways[e.way].highway === 'service' ? 0.15 : 1), dot }; }).filter((q) => q.dot > -0.75);
  const r = rng(hash(c.id, Math.round(c.s * 10), c.way, Math.round(c.x)));
  if (!opts.length) { if (w.oneway) c.s = -1; else { c.dir = (c.dir * -1) as 1 | -1; c.s = c.dir > 0 ? 0.4 : w.length - 0.4; } return; }
  let t = r() * opts.reduce((m, q) => m + q.k, 0), pick = opts[0].e; for (const q of opts) if ((t -= q.k) <= 0) { pick = q.e; break; } const nw = g.ways[pick.way];
  c.way = pick.way; c.dir = pick.atStart ? 1 : -1; c.s = pick.atStart ? 0.3 : nw.length - 0.3; c.cruise = nw.speed * (0.88 + 0.24 * ((c.id % 97) / 97)) * (c.kind === 'bus' || c.kind === 'truck' ? 0.82 : 1); c.lane = Math.min(c.lane ?? 0, (nw.lanes ?? 1) - 1);
}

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
  // követés: ugyanazon az úton, irányban és sávban az előttünk haladó
  const rows = new Map<string, Car[]>(); for (const c of cars) { const k = `${c.way}|${c.dir}|${c.lane ?? 0}`, l = rows.get(k); if (l) l.push(c); else rows.set(k, [c]); } const lead = new Map<Car, number>(); for (const l of rows.values()) { l.sort((a, b) => (b.s - a.s) * a.dir); for (let i = 1; i < l.length; i++) lead.set(l[i], Math.abs(l[i - 1].s - l[i].s) - (carLength(l[i - 1].kind ?? 'sedan') + carLength(l[i].kind ?? 'sedan')) / 2); }
  for (const c of cars) {
    const gate = gateAhead(c, gates), gap = lead.get(c), wy = graph.ways[c.way], toEnd = c.dir > 0 ? wy.length - c.s : c.s;
    let want = c.cruise; if (gap !== undefined) want = Math.min(want, Math.max(0, (gap - 2.2) * 0.75)); if (toEnd < 14 && wy.highway !== 'motorway' && wy.highway !== 'trunk') want = Math.min(want, 6 + toEnd * 0.35);
    if (gate?.closed) {
      if (gate.dist < STOP_BEFORE + 1.2) want = 0;
      else if (gate.dist < SLOW_BEFORE) want = c.cruise * (gate.dist - STOP_BEFORE) / (SLOW_BEFORE - STOP_BEFORE);
    }
    if (c.speed < want) c.speed = Math.min(want, c.speed + 2.6 * dt);
    else c.speed = Math.max(want, c.speed - 8.5 * dt);
    if (gate?.closed && gate.dist < STOP_BEFORE) c.speed = Math.min(c.speed, Math.max(0, (gate.dist - 5.2) * 1.1));
    c.s += c.dir * c.speed * dt;
    const w = graph.ways[c.way];
    if (c.dir > 0 ? c.s > w.length - 0.2 : c.s < 0.2) pickNext(graph, c);
    const x0 = c.x, y0 = c.y; poseCar(c, graph, heightAt); if (c.yaw !== undefined) { // úttörésnél a hely és az irány is simán vált
      if (Math.hypot(c.x - x0, c.y - y0) < 9) { const k = Math.min(1, dt * 5); const jump = Math.hypot(c.x - x0, c.y - y0) - Math.abs(c.speed * dt) * 1.6; if (jump > 0.02) { c.x = x0 + (c.x - x0) * Math.max(k, 0.12); c.y = y0 + (c.y - y0) * Math.max(k, 0.12); } }
      let d = c.heading - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += d * Math.min(1, dt * (1 + c.speed * 0.55)); }
  }
}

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
  constructor(g: RoadGraph, h: HeightFn) { this.g = g; this.h = h; this.mid = g.ways.map((w) => ({ ...pointOnWay(w, w.length / 2), r: w.length / 2 })); }
  private weight(w: RoadWay): number { return w.length * (w.lanes ?? 1) * (/motorway|trunk|primary/.test(w.highway) ? 3 : /secondary/.test(w.highway) ? 2.6 : /tertiary/.test(w.highway) ? 1.6 : w.highway === 'service' ? 0.12 : 0.4); }
  update(x: number, y: number, demand: number, gates: CrossGate[], dt: number): void {
    const fresh = Math.hypot(x - this.at.x, y - this.at.y); if (fresh > 60) { this.at = { x, y }; this.cand = []; this.total = 0; for (let i = 0; i < this.mid.length; i++) if (Math.hypot(this.mid[i].x - x, this.mid[i].y - y) < NEAR + this.mid[i].r) { const w = this.weight(this.g.ways[i]); this.cand.push({ i, w }); this.total += w; } }
    for (let i = this.cars.length - 1; i >= 0; i--) { const c = this.cars[i]; if (c.s < 0 || Math.hypot(c.x - x, c.y - y) > FAR) this.cars.splice(i, 1); }
    const want = Math.min(MAX, Math.round((this.total / 170) * demand)), init = fresh > 1500 || !this.cars.length; for (let t = 0; t < (init ? 900 : 5) && this.cars.length < want; t++) this.spawn(x, y, init ? 0 : NEAR * 0.62);
    if (dt > 0) stepCars(this.cars, this.g, gates, this.h, dt);
  }
  private spawn(x: number, y: number, min: number): void {
    const r = rng(hash('forgalom', this.n++)); let t = r() * this.total, k = this.cand[0]?.i ?? -1; for (const c of this.cand) if ((t -= c.w) <= 0) { k = c.i; break; } if (k < 0) return; const w = this.g.ways[k], u = r(), kind: CarKind = u < 0.3 ? 'hatch' : u < 0.5 ? 'sedan' : u < 0.68 ? 'wagon' : u < 0.85 ? 'suv' : u < 0.94 ? 'van' : u < 0.97 ? 'truck' : /primary|secondary|tertiary|trunk/.test(w.highway) ? 'bus' : 'hatch';
    const s = 3 + r() * Math.max(0.1, w.length - 6), dir: 1 | -1 = w.oneway || r() < 0.5 ? 1 : -1, c: Car = { id: this.n, way: k, s, dir, speed: w.speed * 0.9, cruise: w.speed * (0.88 + 0.24 * r()), x: 0, y: 0, h: 0, heading: 0, paint: kind === 'bus' ? (r() < 0.6 ? 0x0a5fa8 : 0xd9a400) : kind === 'truck' ? 0xb9bcc0 : PAINT[Math.floor(r() * PAINT.length)], kind, lane: Math.floor(r() * (w.lanes ?? 1)) };
    poseCar(c, this.g, this.h); c.yaw = c.heading; const d = Math.hypot(c.x - x, c.y - y); if (d < min || d > NEAR + 60 || this.cars.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < 11)) return; this.cars.push(c);
  }
}
/** Fénycsóva az autó előtt az úton (0..1 × 0..1 UV, a hossz a haladás iránya). */
function beamGeometry(): BufferGeometry { const g = new BufferGeometry(), L = 17, W = 3.6, n = 6, p: number[] = [], u: number[] = [], ix: number[] = []; for (let i = 0; i <= n; i++) for (const s of [0, 1]) { p.push((s - 0.5) * 2 * W, 0.07, -(i / n) * L); u.push(s, i / n); } for (let i = 0; i < n; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(u), 2)); g.setIndex(ix); return g; }

export function carDynamics(w: DynWorld): DynamicDef[] {
  let traffic: RoadTraffic | null = null;
  return [{
    id: 'elet-autok', x: 0, y: 0, h: 0, radius: 1e9,
    build: () => {
      const g = new Group(), body = {} as Record<CarKind, InstancedMesh>, lamp = {} as Record<CarKind, InstancedMesh>, mk = (geo: BufferGeometry, m: string, n: number, shadow: boolean) => { const q = new InstancedMesh(geo, getMaterial(m), n); q.instanceMatrix.setUsage(DynamicDrawUsage); q.frustumCulled = false; q.castShadow = shadow; q.receiveShadow = shadow; q.count = 0; g.add(q); return q; };
      for (const k of CAR_KINDS) { body[k] = mk(carGeometry(k), 'life_car', PER, true); body[k].setColorAt(0, _c.setHex(0xffffff)); lamp[k] = mk(carLightGeometry(k), 'life_carlight', PER, false); } const beam = mk(beamGeometry(), 'life_beam', MAX, false); beam.renderOrder = 6; g.userData = { body, lamp, beam };
      void loadOsm().then((osm) => { if (osm) traffic = new RoadTraffic(buildRoadGraph(osm), (x, y) => w.ground.heightAt(x, y)); }); return g;
    },
    update: (o, { dt, sim }) => {
      if (!traffic || !w.eye) return; const r = o.parent!, ox = -r.position.x, oh = -r.position.y, oz = -r.position.z; o.position.set(ox, oh, oz); traffic.update(w.eye.x, -w.eye.z, roadDemand(sim.time), crossingGates(w.net.crossings, sim), dt);
      const { body, lamp, beam } = o.userData as { body: Record<CarKind, InstancedMesh>; lamp: Record<CarKind, InstancedMesh>; beam: InstancedMesh }, n = {} as Record<CarKind, number>, night = HEV.hevNight.value > 0.05; for (const k of CAR_KINDS) n[k] = 0; let nb = 0;
      for (const c of traffic.cars) {
        const k = c.kind ?? 'sedan', i = n[k]; if (i >= PER) continue; n[k]++; const L = 1.4, fx = Math.cos(c.yaw!), fy = Math.sin(c.yaw!), a = w.ground.heightAt(c.x + fx * L, c.y + fy * L), b = w.ground.heightAt(c.x - fx * L, c.y - fy * L), pitch = Math.max(-0.14, Math.min(0.14, Math.atan2(a - b, 2 * L)));
        _q.setFromAxisAngle(UP, headingToRotY(c.yaw!)).multiply(_q2.setFromAxisAngle(XA, pitch)); _p.set(c.x - ox, (a + b) / 2 + 0.05 - oh, -c.y - oz); _m.compose(_p, _q, _s); body[k].setMatrixAt(i, _m); body[k].setColorAt(i, _c.setHex(c.paint)); lamp[k].setMatrixAt(i, _m); if (night && nb < MAX) { _p.x += fx * (carFront(k) - 0.2); _p.z -= fy * (carFront(k) - 0.2); beam.setMatrixAt(nb++, _m.compose(_p, _q, _s)); }
      }
      for (const k of CAR_KINDS) for (const q of [body[k], lamp[k]]) { q.count = n[k]; q.visible = n[k] > 0; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; } beam.count = nb; beam.visible = nb > 0; beam.instanceMatrix.needsUpdate = true;
    },
    dispose: (o) => { for (const q of o.children) (q as InstancedMesh).geometry.dispose(); },
  }];
}
const _q2 = new Quaternion(), XA = new Vector3(1, 0, 0);
export function carTriangleCount(): number { return triangleCount(carGeometry()); }

registerDynamics(carDynamics);
