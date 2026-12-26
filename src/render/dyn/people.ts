// Peron- és gyalogátkelő-utasok. Determinisztikus (rng.ts). Megjelenítés: egy InstancedMesh. Bekötés: library.ts importálja ezt a fájlt.
import { Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { headingToRotY } from '../../core/coords.ts';
import { hash, rng } from '../../core/rng.ts';
import type { StationData, TrainPose } from '../../core/types.ts';
import type { TrackNetwork } from '../../core/track.ts';
import type { Simulation } from '../../sim/contract.ts';
import { getMaterial } from '../materials.ts';
import { personGeometry, triangleCount } from '../mdl/life.ts';
import { type DynamicDef, type DynWorld, registerDynamics } from '../dynamic.ts';
import '../mat/life.ts';

export const PEOPLE_VIEW_M = 170;
export const PEOPLE_PER_PLATFORM = 3;
export const PLATFORM_TOP = 0.30; // C: fallback peron teteje a sínkorona felett
const WALK = 1.15, APPROACH_M = 95, EDGE_INSET = 0.85, WAIT_INSET = 2.15;

export type PersonMode = 'wait' | 'edge' | 'cross';
export interface Person {
  id: string; station: number; kind: 'platform' | 'foot';
  x: number; y: number; h: number; heading: number;
  waitX: number; waitY: number; edgeX: number; edgeY: number;
  mode: PersonMode; shirt: number;
}

export interface HeightFn { (x: number, y: number): number }

const SHIRTS = [0xd8d2c4, 0x2c4a7a, 0x6a2a28, 0x2e4a32, 0x3a3a3c, 0xc4b48a, 0x4a3060, 0xd0d4d8];

function polyPts(poly: number[]): { x: number; y: number }[] {
  const p: { x: number; y: number }[] = [];
  for (let i = 0; i < poly.length; i += 2) p.push({ x: poly[i], y: poly[i + 1] });
  return p;
}
function polyLen(pts: { x: number; y: number }[]): number {
  let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return L;
}
function along(pts: { x: number; y: number }[], s: number): { x: number; y: number; tx: number; ty: number } {
  let left = Math.max(0, s);
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y, L = Math.hypot(dx, dy) || 1;
    if (left <= L || i === pts.length - 1) { const t = Math.min(1, left / L); return { x: pts[i - 1].x + dx * t, y: pts[i - 1].y + dy * t, tx: dx / L, ty: dy / L }; }
    left -= L;
  }
  const a = pts[0], b = pts[pts.length - 1] ?? a, L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: a.x, y: a.y, tx: (b.x - a.x) / L, ty: (b.y - a.y) / L };
}

function standH(x: number, y: number, railH: number, heightAt: HeightFn): number {
  return Math.max(heightAt(x, y), railH + PLATFORM_TOP);
}

/** Megállónként néhány várakozó; gyalogátkelőnként legfeljebb kettő. */
export function spawnPeople(stations: StationData[], net: TrackNetwork, heightAt: HeightFn): Person[] {
  const out: Person[] = [];
  for (const st of stations) {
    const railH = net.out.at(st.out.s).h;
    if (!st.platforms.length) {
      const r = rng(hash('ors', st.index));
      for (let k = 0; k < 4; k++) {
        const x = st.out.x + 4 + r() * 18, y = st.out.y + (r() - 0.5) * 6, h = standH(x, y, railH, heightAt);
        out.push({ id: `p${st.index}|o${k}`, station: st.index, kind: 'platform', x, y, h, heading: 0, waitX: x, waitY: y, edgeX: x, edgeY: y - 1.2, mode: 'wait', shirt: SHIRTS[Math.floor(r() * SHIRTS.length)] });
      }
      continue;
    }
    for (const pl of st.platforms) {
      if (!pl.poly || pl.poly.length < 4) continue;
      const pts = polyPts(pl.poly), L = polyLen(pts); if (L < 8) continue;
      const r = rng(hash(pl.osm, st.index, 'utas'));
      const n = 2 + Math.floor(r() * (PEOPLE_PER_PLATFORM - 1));
      for (let k = 0; k < n; k++) {
        const s = 4 + r() * Math.max(1, L - 8), a = along(pts, s);
        const mid = net.out.project(a.x, a.y, 40) ?? net.in.project(a.x, a.y, 40);
        let nx = -a.ty, ny = a.tx;
        if (mid) {
          const p = (net.out.project(a.x, a.y, 40) ? net.out : net.in).at(mid.s);
          const vx = a.x - p.x, vy = a.y - p.y; if (vx * nx + vy * ny < 0) { nx = -nx; ny = -ny; }
        }
        const waitX = a.x + nx * WAIT_INSET, waitY = a.y + ny * WAIT_INSET;
        const edgeX = a.x + nx * EDGE_INSET, edgeY = a.y + ny * EDGE_INSET;
        const h = standH(waitX, waitY, railH, heightAt);
        const face = Math.atan2(-ny, -nx);
        out.push({
          id: `p${st.index}|${pl.osm}|${k}`, station: st.index, kind: 'platform',
          x: waitX, y: waitY, h, heading: face, waitX, waitY, edgeX, edgeY, mode: 'wait',
          shirt: SHIRTS[Math.floor(r() * SHIRTS.length)],
        });
      }
    }
  }
  for (const c of net.crossings) {
    if (c.kind !== 'foot' || c.roadAngle === undefined) continue;
    const r = rng(hash(c.node, 'gyalog')); if (r() > 0.55) continue;
    const dx = Math.cos(c.roadAngle), dy = Math.sin(c.roadAngle), side = r() < 0.5 ? 1 : -1;
    const waitX = c.x - dx * 5.5 * side, waitY = c.y - dy * 5.5 * side;
    const edgeX = c.x + dx * 5.5 * side, edgeY = c.y + dy * 5.5 * side;
    const h = Math.max(heightAt(waitX, waitY), c.h);
    out.push({
      id: `f${c.node}`, station: -1, kind: 'foot', x: waitX, y: waitY, h, heading: Math.atan2(dy * side, dx * side),
      waitX, waitY, edgeX, edgeY, mode: 'wait', shirt: SHIRTS[Math.floor(r() * SHIRTS.length)],
    });
  }
  return out;
}

function trainsOf(sim: Simulation): TrainPose[] { return [sim.player, ...sim.traffic]; }

function stationBusy(st: StationData, trains: TrainPose[], net: TrackNetwork): { near: boolean; doors: boolean } {
  let near = false, doors = false;
  for (const tr of trains) {
    const stop = net.path(tr.track).data.stops[st.index];
    if (stop === undefined) continue;
    const d = Math.abs(tr.s - stop);
    if (d < APPROACH_M) near = true;
    if (d < 28 && (tr.doorL > 0.2 || tr.doorR > 0.2) && Math.abs(tr.speed) < 1.2) doors = true;
  }
  return { near, doors };
}

function footBlocked(cNode: number, net: TrackNetwork, trains: TrainPose[]): boolean {
  const c = net.crossings.find((q) => q.node === cNode); if (!c) return false;
  for (const tr of trains) {
    const sCross = tr.track === 'out' ? c.km : net.fromKm('in', c.km);
    if (Math.abs(tr.s - sCross) < 70) return true;
  }
  return false;
}

function moveToward(p: Person, tx: number, ty: number, dt: number): void {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d < 0.04) { p.x = tx; p.y = ty; return; }
  const step = Math.min(d, WALK * dt); p.x += (dx / d) * step; p.y += (dy / d) * step; p.heading = Math.atan2(dy, dx);
}

/** Várakozás; vonat érkezésekor a peron széle felé. Ajtókor a peronon marad. */
export function stepPeople(people: Person[], stations: StationData[], net: TrackNetwork, sim: Simulation, dt: number): void {
  const trains = trainsOf(sim);
  const busy = stations.map((st) => stationBusy(st, trains, net));
  for (const p of people) {
    if (p.kind === 'platform') {
      const b = busy[p.station] ?? { near: false, doors: false };
      if (b.near || b.doors) { p.mode = 'edge'; moveToward(p, p.edgeX, p.edgeY, dt); }
      else { p.mode = 'wait'; moveToward(p, p.waitX, p.waitY, dt); }
    } else {
      const node = +p.id.slice(1);
      if (footBlocked(node, net, trains)) { p.mode = 'wait'; moveToward(p, p.waitX, p.waitY, dt); }
      else {
        const atWait = Math.hypot(p.x - p.waitX, p.y - p.waitY) < 0.2;
        const atEdge = Math.hypot(p.x - p.edgeX, p.y - p.edgeY) < 0.2;
        if (p.mode !== 'cross') p.mode = 'cross';
        if (atWait) moveToward(p, p.edgeX, p.edgeY, dt);
        else if (atEdge) { const wx = p.waitX, wy = p.waitY; p.waitX = p.edgeX; p.waitY = p.edgeY; p.edgeX = wx; p.edgeY = wy; }
        else moveToward(p, p.edgeX, p.edgeY, dt);
      }
    }
  }
}

export function peopleTriangleBudget(visible: number): number { return visible * triangleCount(personGeometry()); }

function rebase(o: Object3D): { ox: number; oy: number; oh: number } {
  const r = o.parent; const ox = r ? -r.position.x : 0, oh = r ? -r.position.y : 0, oy = r ? r.position.z : 0;
  o.position.set(ox, oh, -oy); return { ox, oy, oh };
}

const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(1, 1, 1), _c = new Color();

export function peopleDynamics(w: DynWorld): DynamicDef[] {
  const people = spawnPeople(w.stations, w.net, (x, y) => w.ground.heightAt(x, y));
  return [{
    id: 'elet-emberek', x: 0, y: 0, h: 0, radius: 60000,
    build: () => {
      const g = new Group(), geo = personGeometry(), mesh = new InstancedMesh(geo, getMaterial('life_person'), Math.max(8, people.length));
      mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.count = 0; g.add(mesh); g.userData = { mesh, people, tris: triangleCount(geo) }; return g;
    },
    update: (o, { dt, sim }) => {
      stepPeople(people, w.stations, w.net, sim, dt);
      const { ox, oy, oh } = rebase(o), mesh = (o.userData as { mesh: InstancedMesh }).mesh;
      let n = 0;
      for (const p of people) {
        _p.set(p.x - ox, p.h - oh, -(p.y - oy)); _q.setFromAxisAngle(new Vector3(0, 1, 0), headingToRotY(p.heading));
        mesh.setMatrixAt(n, _m.compose(_p, _q, _s)); mesh.setColorAt(n, _c.setHex(p.shirt)); n++;
        if (n >= mesh.instanceMatrix.count) break;
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose: (o) => { const mesh = (o.userData as { mesh: InstancedMesh }).mesh; mesh.geometry.dispose(); },
  }];
}

registerDynamics(peopleDynamics);
