// Utasok a peronon és a gyalogátkelőkben. A várakozóhelyek a megépített peronmodellből jönnek (perons.json, tools/data/perons.ts).
// Vonatra várnak, nyitott ajtónál fel- és leszállnak. Determinisztikus mag, egyetlen példányosított rajzolás.
import { Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { headingToRotY } from '../../core/coords.ts';
import { hash, rng } from '../../core/rng.ts';
import type { TrackId, TrainPose } from '../../core/types.ts';
import type { TrackNetwork } from '../../core/track.ts';
import type { Simulation } from '../../sim/contract.ts';
import { getMaterial } from '../materials.ts';
import { personGeometry, triangleCount } from '../mdl/life.ts';
import { type DynamicDef, type DynWorld, registerDynamics } from '../dynamic.ts';
import '../mat/life.ts';

/** Egy megálló egyik irányának peronja. pts: [x, y, h, s, d] szabad, járható pontok; side: −1 bal, +1 jobb a menetirány szerint. */
export interface Peron { station: number; track: TrackId; side: number; pts: number[][] }
export type PersonMode = 'wait' | 'board' | 'gone' | 'leave' | 'cross' | 'come';
export interface Person { id: string; peron: number; node?: number; x: number; y: number; h: number; tx: number; ty: number; th: number; home: number; heading: number; mode: PersonMode; stage: number; timer: number; pace: number; phase: number; amp: number; seed: number; shirt: number; size: number; reserve: boolean; a?: [number, number]; b?: [number, number] }
/** ajtók távolsága a vonat elejétől (m), kisegységenként; forrás: a járműmodell ajtótengelyei */
export const DOORS = [2.55, 8.8, 15.05, 20.52, 26.72, 32.92, 38.38, 44.63, 50.88];
const SHIRTS = [0xb9b2a2, 0x27416b, 0x6a2a28, 0x2e4a32, 0x2a2a2c, 0xa8925f, 0x4a3060, 0xc9ced4, 0x1c1d22, 0x8c4a2a, 0x35606e, 0x7c8087], ACTIVE = 900;

export function spawnPeople(perons: Peron[], net: TrackNetwork, heightAt: (x: number, y: number) => number): Person[] {
  const out: Person[] = [], mk = (id: string, peron: number, r: () => number): Person => ({ id, peron, x: 0, y: 0, h: 0, tx: 0, ty: 0, th: 0, home: 0, heading: 0, mode: 'wait', stage: 0, timer: 0, pace: 1.1 + r() * 0.5, phase: r() * 6, amp: 0, seed: r(), shirt: SHIRTS[Math.floor(r() * SHIRTS.length)], size: 0.93 + r() * 0.13, reserve: false });
  perons.forEach((p, k) => {
    if (!p.pts.length) return; const r = rng(hash('utas', p.station, p.track)), n = Math.min(Math.ceil(p.pts.length / 5), (p.station === 0 ? 14 : 5) + Math.floor(r() * 6)), used: number[] = [];
    for (let i = 0; i < n + 4; i++) {
      const q = mk(`p${p.station}|${p.track}|${i}`, k, r); let at = 0; for (let t = 0; t < 12; t++) { at = Math.floor(r() * p.pts.length); const c = p.pts[at]; if (used.every((u) => Math.hypot(p.pts[u][0] - c[0], p.pts[u][1] - c[1]) > 0.9)) break; } const c = p.pts[at];
      [q.x, q.y, q.h] = c; [q.tx, q.ty, q.th] = c; q.home = at; q.heading = net.path(p.track).at(c[3]).heading + p.side * (Math.PI / 2) + (r() - 0.5) * 1.7; if (i >= n) { q.reserve = true; q.mode = 'gone'; } else used.push(at); out.push(q);
    }
  });
  for (const c of net.crossings) { if (c.kind !== 'foot' || c.roadAngle === undefined) continue; const r = rng(hash(c.node, 'gyalog')); if (r() > 0.6) continue; const dx = Math.cos(c.roadAngle) * 6, dy = Math.sin(c.roadAngle) * 6, q = mk(`f${c.node}`, -1, r); q.node = c.node; q.mode = 'cross'; q.a = [c.x - dx, c.y - dy]; q.b = [c.x + dx, c.y + dy]; [q.x, q.y] = q.a; q.h = Math.max(heightAt(q.x, q.y), c.h - 0.1); q.th = q.h; out.push(q); }
  return out;
}
/** Lépés a cél felé; igaz, ha odaért. */
function walk(p: Person, dt: number, k = 1): boolean { const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), v = p.pace * k * dt; if (d <= v || d < 0.03) { p.x = p.tx; p.y = p.ty; p.h = p.th; p.amp = Math.max(0, p.amp - dt * 5); return true; } p.x += (dx / d) * v; p.y += (dy / d) * v; p.h += (p.th - p.h) * (v / d); let a = Math.atan2(dy, dx) - p.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); p.heading += a * Math.min(1, dt * 8); p.phase += v * 4.4; p.amp = Math.min(1, p.amp + dt * 5); return false; }

export function stepPeople(people: Person[], perons: Peron[], net: TrackNetwork, sim: Simulation, dt: number, near?: (x: number, y: number) => number): void {
  const trains: TrainPose[] = [sim.player, ...sim.traffic];
  const state = perons.map((p) => { const c = p.pts[0]; if (!c || (near && near(c[0], c[1]) > ACTIVE)) return null; const stop = net.path(p.track).data.stops[p.station]; let at: TrainPose | null = null, away = 1e9; for (const t of trains) { if (t.track !== p.track) continue; const d = t.s - stop; away = Math.min(away, d < -1 ? -d : d > 60 ? d : 0); if (Math.abs(d) < 46 && Math.abs(t.speed) < 0.5) at = t; } return { at, away, open: !!at && (p.side < 0 ? at.doorL : at.doorR) > 0.6 }; });
  for (const p of people) {
    if (p.node !== undefined) { cross(p, net, trains, dt, near); continue; }
    const S = state[p.peron]; if (!S) continue; const P = perons[p.peron], path = net.path(P.track);
    if (p.mode === 'gone') {
      if (S.open && p.reserve && p.stage === 0) { const doors = doorsOf(S.at!), s = S.at!.s - doors[Math.floor(p.seed * 97) % doors.length], q = path.at(s), n: [number, number] = [Math.sin(q.heading) * P.side, -Math.cos(q.heading) * P.side]; p.stage = 1; p.timer = 0.6 + p.seed * 5; p.x = q.x + n[0] * 0.9; p.y = q.y + n[1] * 0.9; p.h = q.h + 0.82; const f = nearestSpot(P, s + (p.seed - 0.5) * 30); p.tx = f[0]; p.ty = f[1]; p.th = f[2]; }
      else if (p.reserve && p.stage === 1) { if (!S.open) p.stage = 0; else if ((p.timer -= dt) <= 0) { p.mode = 'leave'; p.stage = 0; } }
      else if (!p.reserve && S.away > 90 && (p.timer -= dt) <= 0) { const far = P.pts[p.seed < 0.5 ? 0 : P.pts.length - 1], c = P.pts[p.home]; [p.x, p.y, p.h] = far; [p.tx, p.ty, p.th] = c; p.mode = 'come'; }
      continue;
    }
    if (p.mode === 'leave') { if (walk(p, dt)) { if (p.stage === 0) { const e = P.pts[p.seed < 0.5 ? 0 : P.pts.length - 1]; [p.tx, p.ty, p.th] = e; p.stage = 1; } else { p.mode = 'gone'; p.stage = S.open ? 2 : 0; } } if (p.stage === 2 && !S.open) p.stage = 0; continue; }
    if (p.mode === 'come') { if (walk(p, dt)) p.mode = 'wait'; if (!S.open) continue; p.mode = 'wait'; }
    if (p.mode === 'wait') {
      p.amp = Math.max(0, p.amp - dt * 5); if (S.open) { const doors = doorsOf(S.at!); let best = 1e9, s = 0; const me = P.pts[p.home][3]; for (const d of doors) { const q = S.at!.s - d; if (Math.abs(q - me) < best) { best = Math.abs(q - me); s = q; } } const q = path.at(s), n = [Math.sin(q.heading) * P.side, -Math.cos(q.heading) * P.side], jitter = (p.seed - 0.5) * 0.7; p.tx = q.x + n[0] * 1.95 + Math.cos(q.heading) * jitter; p.ty = q.y + n[1] * 1.95 + Math.sin(q.heading) * jitter; p.th = P.pts[p.home][2]; p.mode = 'board'; p.stage = 0; p.timer = 1 + p.seed * 3.5; }
      else if (S.away < 160) { const q = path.at(P.pts[p.home][3]); let a = q.heading + Math.PI - P.side * 0.5 - p.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); p.heading += a * Math.min(1, dt * 1.6); } continue;
    }
    if (p.mode === 'board') {
      if (!S.open && p.stage < 2) { const c = P.pts[p.home]; [p.tx, p.ty, p.th] = c; p.mode = 'come'; continue; }
      if (p.stage === 0) { if ((p.timer -= dt) > 0) continue; if (walk(p, dt, 1.25)) { const n = net.path(P.track).project(p.x, p.y, 8); if (n) { const q = path.at(n.s); p.tx = q.x + Math.sin(q.heading) * P.side * 0.7; p.ty = q.y - Math.cos(q.heading) * P.side * 0.7; p.th = q.h + 0.82; } p.stage = 2; } }
      else if (walk(p, dt)) { p.mode = 'gone'; p.stage = 0; p.timer = 15 + p.seed * 80; }
    }
  }
}
const doorsOf = (t: TrainPose): number[] => (t.spec.units === 2 ? [...DOORS, ...DOORS.map((d) => d + 53.43)] : DOORS);
function nearestSpot(P: Peron, s: number): number[] { let b = P.pts[0], d = 1e9; for (const q of P.pts) { const e = Math.abs(q[3] - s) + Math.abs(Math.abs(q[4]) - 3.2) * 2; if (e < d) { d = e; b = q; } } return b; }
function cross(p: Person, net: TrackNetwork, trains: TrainPose[], dt: number, near?: (x: number, y: number) => number): void {
  if (near && near(p.x, p.y) > 500) return; const c = net.crossings.find((q) => q.node === p.node)!, [a, b] = [p.a!, p.b!], onTrack = Math.hypot(p.x - c.x, p.y - c.y) < 4.5, block = trains.some((t) => { const s = t.track === 'out' ? c.km : net.fromKm('in', c.km), d = s - t.s; return d > -60 && d < 190; });
  const to = p.stage ? a : b; p.tx = to[0]; p.ty = to[1]; if (p.timer > 0) { p.timer -= dt; p.amp = 0; return; } if (block && !onTrack) { p.amp = 0; return; } if (walk(p, dt)) { p.stage = 1 - p.stage; p.timer = 6 + p.seed * 30; }
}

const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), _c = new Color(), UP = new Vector3(0, 1, 0);
export function peopleDynamics(w: DynWorld): DynamicDef[] {
  let people: Person[] = [], perons: Peron[] = [];
  return [{
    id: 'elet-emberek', x: 0, y: 0, h: 0, radius: 1e9,
    build: () => {
      const g = new Group(), geo = personGeometry(), MAX = 260, mesh = new InstancedMesh(geo, getMaterial('life_person'), MAX), walkA = new InstancedBufferAttribute(new Float32Array(MAX * 3), 3); walkA.setUsage(DynamicDrawUsage); geo.setAttribute('aWalk', walkA);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.setColorAt(0, _c.setHex(0xffffff)); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.count = 0; g.add(mesh); g.userData = { mesh, walkA };
      fetch(new URL('data/perons.json', document.baseURI)).then((r) => r.json()).then((d: Peron[]) => { perons = d; people = spawnPeople(d, w.net, (x, y) => w.ground.heightAt(x, y)); }).catch((e) => console.error('utasok:', e)); return g;
    },
    update: (o, { dt, sim }) => {
      const r = o.parent!, ox = -r.position.x, oh = -r.position.y, oz = -r.position.z, eye = w.eye ?? { x: ox, y: oh, z: oz }; o.position.set(ox, oh, oz); const near = (x: number, y: number) => Math.hypot(x - eye.x, -y - eye.z);
      if (dt > 0) stepPeople(people, perons, w.net, sim, dt, near); const { mesh, walkA } = o.userData as { mesh: InstancedMesh; walkA: InstancedBufferAttribute }; let n = 0;
      for (const p of people) { if (p.mode === 'gone' || n >= mesh.instanceMatrix.count || near(p.x, p.y) > 330) continue; _p.set(p.x - ox, p.h - oh, -p.y - oz); _q.setFromAxisAngle(UP, headingToRotY(p.heading)); mesh.setMatrixAt(n, _m.compose(_p, _q, _s.setScalar(p.size))); mesh.setColorAt(n, _c.setHex(p.shirt)); walkA.setXYZ(n, p.phase, p.amp, p.seed); n++; }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true; walkA.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose: (o) => { (o.userData as { mesh: InstancedMesh }).mesh.geometry.dispose(); },
  }];
}
export function peopleTriangleBudget(visible: number): number { return visible * triangleCount(personGeometry()); }
registerDynamics(peopleDynamics);
