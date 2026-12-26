// Mozgó autók OSM-utakon. Parkoló autók: env/props.ts, azokat nem mozgatjuk. Sorompó: sim.crossing().
import { Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { headingToRotY } from '../../core/coords.ts';
import { hash, rng } from '../../core/rng.ts';
import type { CrossingData, OsmFile, OsmWay } from '../../core/types.ts';
import type { Simulation } from '../../sim/contract.ts';
import { getMaterial } from '../materials.ts';
import { carGeometry, triangleCount } from '../mdl/life.ts';
import { type DynamicDef, type DynWorld, registerDynamics } from '../dynamic.ts';
import '../mat/life.ts';

export const CARS_VIEW_M = 240;
export const CAR_CAP = 72;
const LANE = 1.45, STOP_BEFORE = 9.0, SLOW_BEFORE = 32;

const CAR_HW = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
const SPEED: Record<string, number> = { motorway: 22, trunk: 18, primary: 13.5, secondary: 12.5, tertiary: 11.5, unclassified: 10, residential: 8.5, living_street: 6.5, service: 5.5, motorway_link: 12, trunk_link: 11, primary_link: 10, secondary_link: 10, tertiary_link: 9 };
const PAINT = [0xd8d8d4, 0x1a1c1e, 0x6a6e72, 0x7a1c1c, 0x1a2e5a, 0x2a2c2e, 0xb8b4a8, 0x1a3a32, 0xc45a18, 0x3a4a38];

export interface HeightFn { (x: number, y: number): number }
export interface RoadWay {
  id: number; highway: string; oneway: boolean; pts: { x: number; y: number }[]; cum: number[]; length: number; speed: number;
}
export interface RoadGraph { ways: RoadWay[]; byEnd: Map<string, { way: number; atStart: boolean }[]> }
export interface Car {
  id: number; way: number; s: number; dir: 1 | -1; speed: number; cruise: number;
  x: number; y: number; h: number; heading: number; paint: number;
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
    const idx = ways.length; ways.push({ id: w.i, highway: hw, oneway, pts, cum, length, speed });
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
  c.x = p.x + rx * LANE; c.y = p.y + ry * LANE; c.h = heightAt(c.x, c.y) + 0.04; c.heading = Math.atan2(ty, tx);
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

function pickNext(g: RoadGraph, c: Car): void {
  const w = g.ways[c.way], end = c.dir > 0 ? w.pts[w.pts.length - 1] : w.pts[0];
  const opts = (g.byEnd.get(endKey(end.x, end.y)) ?? []).filter((e) => e.way !== c.way);
  const r = rng(hash(c.id, Math.round(c.s * 10), c.way));
  if (!opts.length) { c.dir = (c.dir * -1) as 1 | -1; c.s = c.dir > 0 ? 0.4 : w.length - 0.4; return; }
  const pick = opts[Math.floor(r() * opts.length)], nw = g.ways[pick.way];
  c.way = pick.way;
  if (pick.atStart) { c.dir = 1; c.s = 0.3; } else { c.dir = -1; c.s = nw.length - 0.3; }
  if (nw.oneway && c.dir < 0) { c.dir = 1; c.s = 0.3; }
  c.cruise = nw.speed;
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
    const ahead = dx * fx + dy * fy; if (ahead < -3) continue;
    if (!best || dist < best.dist) best = { dist, closed: q.closed };
  }
  return best;
}

export function stepCars(cars: Car[], graph: RoadGraph, gates: CrossGate[], heightAt: HeightFn, dt: number): void {
  for (const c of cars) {
    const gate = gateAhead(c, gates);
    let want = c.cruise;
    if (gate?.closed) {
      if (gate.dist < STOP_BEFORE + 1.2) want = 0;
      else if (gate.dist < SLOW_BEFORE) want = c.cruise * (gate.dist - STOP_BEFORE) / (SLOW_BEFORE - STOP_BEFORE);
    }
    if (c.speed < want) c.speed = Math.min(want, c.speed + 2.6 * dt);
    else c.speed = Math.max(want, c.speed - 8.5 * dt);
    if (gate?.closed && gate.dist < STOP_BEFORE) c.speed = Math.min(c.speed, Math.max(0, (gate.dist - 5.2) * 1.1));
    c.s += c.dir * c.speed * dt;
    const w = graph.ways[c.way];
    if (c.s > w.length - 0.2 || c.s < 0.2) pickNext(graph, c);
    poseCar(c, graph, heightAt);
  }
}

function rebase(o: Object3D): { ox: number; oy: number; oh: number } {
  const r = o.parent; const ox = r ? -r.position.x : 0, oh = r ? -r.position.y : 0, oy = r ? r.position.z : 0;
  o.position.set(ox, oh, -oy); return { ox, oy, oh };
}

const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(1, 1, 1), _c = new Color();

interface CarLive { mesh: InstancedMesh; cars: Car[]; graph: RoadGraph | null; loading: boolean }

async function loadOsm(): Promise<OsmFile | null> {
  if (typeof document === 'undefined') return null;
  try { const r = await fetch(new URL('data/osm.json', document.baseURI)); if (!r.ok) return null; return await r.json() as OsmFile; }
  catch { return null; }
}

export function carDynamics(w: DynWorld): DynamicDef[] {
  return [{
    id: 'elet-autok', x: 0, y: 0, h: 0, radius: 60000,
    build: () => {
      const g = new Group(), geo = carGeometry(), mesh = new InstancedMesh(geo, getMaterial('life_car'), CAR_CAP);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.count = 0; g.add(mesh);
      const live: CarLive = { mesh, cars: [], graph: null, loading: true }; g.userData = live;
      loadOsm().then((osm) => {
        live.loading = false; if (!osm) return;
        live.graph = buildRoadGraph(osm); live.cars = spawnCars(live.graph, (x, y) => w.ground.heightAt(x, y), nearTrack(w.net), w.net.crossings);
      });
      return g;
    },
    update: (o, { dt, sim }) => {
      const live = o.userData as CarLive; if (!live.graph) return;
      stepCars(live.cars, live.graph, crossingGates(w.net.crossings, sim), (x, y) => w.ground.heightAt(x, y), dt);
      const { ox, oy, oh } = rebase(o), mesh = live.mesh; let n = 0;
      for (const c of live.cars) {
        _p.set(c.x - ox, c.h - oh, -(c.y - oy)); _q.setFromAxisAngle(new Vector3(0, 1, 0), headingToRotY(c.heading));
        mesh.setMatrixAt(n, _m.compose(_p, _q, _s)); mesh.setColorAt(n, _c.setHex(c.paint)); n++;
        if (n >= CAR_CAP) break;
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose: (o) => { (o.userData as CarLive).mesh.geometry.dispose(); },
  }];
}

export function carTriangleCount(): number { return triangleCount(carGeometry()); }

registerDynamics(carDynamics);
