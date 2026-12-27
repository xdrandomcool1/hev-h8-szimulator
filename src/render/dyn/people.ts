// Utasok a peronon és a gyalogátkelőkben. A várakozóhelyek a megépített peronmodellből jönnek (perons.json, tools/data/perons.ts).
// Vonatra várnak, nyitott ajtónál fel- és leszállnak; a vonatban a people/riders.ts viszi tovább őket. Az alakok a metrós játékból valók (people/crowd.ts).
import { Euler, Group, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { headingToRotY } from '../../core/coords.ts';
import { hash, rng } from '../../core/rng.ts';
import type { TrackId, TrainPose } from '../../core/types.ts';
import type { TrackNetwork } from '../../core/track.ts';
import type { Simulation } from '../../sim/contract.ts';
import { Crowd, dress, KINDS, loadPeople, pastime, SIZE } from '../../people/crowd.ts';
import { ACT, type Act, Body, drive } from '../../people/motion.ts';
import { FLOOR_Y, type Rider, Riders } from '../../people/riders.ts';
import { CONSIST, MXA } from '../../vehicle/dims.ts';
import { carMatrix, liveTrain, rideGain } from '../../vehicle/train.ts';
import { type DynamicDef, type DynWorld, registerDynamics } from '../dynamic.ts';

/** Egy megálló egyik irányának peronja. pts: [x, y, h, s, d] szabad, járható pontok; side: −1 bal, +1 jobb a menetirány szerint. */
export interface Peron { station: number; track: TrackId; side: number; pts: number[][] }
export type PersonMode = 'wait' | 'board' | 'gone' | 'leave' | 'cross' | 'come';
export interface Person { id: string; peron: number; node?: number; x: number; y: number; h: number; tx: number; ty: number; th: number; home: number; heading: number; mode: PersonMode; stage: number; timer: number; pace: number; phase: number; amp: number; seed: number; size: number; reserve: boolean; /** test, ruha, időtöltés */ kind: number; look: number[]; hobby: Act; /** melyik ajtón szállt fel (m a vonat elejétől) */ door?: number; a?: [number, number]; b?: [number, number] }
/** ajtók távolsága a vonat elejétől (m), kisegységenként; forrás: a járműmodell ajtótengelyei */
export const DOORS = [2.55, 8.8, 15.05, 20.52, 26.72, 32.92, 38.38, 44.63, 50.88];
/** forgalmasabb megállók (C) */
const BUSY = new Set([2, 3, 7, 9, 10, 12, 17, 19]), ACTIVE = 900;

export function spawnPeople(perons: Peron[], net: TrackNetwork, heightAt: (x: number, y: number) => number): Person[] {
  const out: Person[] = [], mk = (id: string, peron: number, r: () => number): Person => { const kind = Math.floor(r() * KINDS); return { id, peron, x: 0, y: 0, h: 0, tx: 0, ty: 0, th: 0, home: 0, heading: 0, mode: 'wait', stage: 0, timer: 0, pace: 1.1 + r() * 0.5, phase: r() * 6, amp: 0, seed: r(), size: 0.95 + r() * 0.1, reserve: false, kind, look: dress(r, kind), hobby: pastime(r) }; };
  perons.forEach((p, k) => {
    if (!p.pts.length) return; const r = rng(hash('utas', p.station, p.track)), n = Math.min(Math.ceil(p.pts.length / 5), (p.station === 0 ? 16 : BUSY.has(p.station) ? 9 : 5) + Math.floor(r() * 6)), used: number[] = [];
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

export function stepPeople(people: Person[], perons: Peron[], net: TrackNetwork, sim: Simulation, dt: number, near?: (x: number, y: number) => number, boarded?: (p: Person, t: TrainPose) => void): void {
  const trains: TrainPose[] = [sim.player, ...sim.traffic];
  const state = perons.map((p) => { const c = p.pts[0]; if (!c || (near && near(c[0], c[1]) > ACTIVE)) return null; const stop = net.path(p.track).data.stops[p.station]; let at: TrainPose | null = null, away = 1e9; for (const t of trains) { if (t.track !== p.track) continue; const d = t.s - stop; away = Math.min(away, d < -1 ? -d : d > 60 ? d : 0); if (Math.abs(d) < 46 && Math.abs(t.speed) < 0.5) at = t; } return { at, away, open: !!at && (p.side < 0 ? at.doorL : at.doorR) > 0.6 }; });
  for (const p of people) {
    if (p.node !== undefined) { cross(p, net, trains, dt, near); continue; }
    const S = state[p.peron]; if (!S) continue; const P = perons[p.peron], path = net.path(P.track);
    if (p.mode === 'gone') {
      if (S.open && p.reserve && p.stage === 0 && !(boarded && S.at === sim.player)) { const doors = doorsOf(S.at!), s = S.at!.s - doors[Math.floor(p.seed * 97) % doors.length], q = path.at(s), n: [number, number] = [Math.sin(q.heading) * P.side, -Math.cos(q.heading) * P.side]; p.stage = 1; p.timer = 0.6 + p.seed * 5; p.x = q.x + n[0] * 0.9; p.y = q.y + n[1] * 0.9; p.h = q.h + 0.82; const f = nearestSpot(P, s + (p.seed - 0.5) * 30); p.tx = f[0]; p.ty = f[1]; p.th = f[2]; }
      else if (p.reserve && p.stage === 1) { if (!S.open) p.stage = 0; else if ((p.timer -= dt) <= 0) { p.mode = 'leave'; p.stage = 0; } }
      else if (!p.reserve && S.away > 90 && (p.timer -= dt) <= 0) { const far = P.pts[p.seed < 0.5 ? 0 : P.pts.length - 1], c = P.pts[p.home]; [p.x, p.y, p.h] = far; [p.tx, p.ty, p.th] = c; p.mode = 'come'; }
      continue;
    }
    if (p.mode === 'leave') { if (walk(p, dt)) { if (p.stage === 0) { const e = P.pts[p.seed < 0.5 ? 0 : P.pts.length - 1]; [p.tx, p.ty, p.th] = e; p.stage = 1; } else { p.mode = 'gone'; p.stage = S.open ? 2 : 0; } } if (p.stage === 2 && !S.open) p.stage = 0; continue; }
    if (p.mode === 'come') { if (walk(p, dt)) p.mode = 'wait'; if (!S.open) continue; p.mode = 'wait'; }
    if (p.mode === 'wait') {
      p.amp = Math.max(0, p.amp - dt * 5); if (S.open) { const doors = doorsOf(S.at!); let best = 1e9, s = 0; const me = P.pts[p.home][3]; for (const d of doors) { const q = S.at!.s - d; if (Math.abs(q - me) < best) { best = Math.abs(q - me); s = q; p.door = d; } } const q = path.at(s), n = [Math.sin(q.heading) * P.side, -Math.cos(q.heading) * P.side], jitter = (p.seed - 0.5) * 0.7; p.tx = q.x + n[0] * 1.95 + Math.cos(q.heading) * jitter; p.ty = q.y + n[1] * 1.95 + Math.sin(q.heading) * jitter; p.th = P.pts[p.home][2]; p.mode = 'board'; p.stage = 0; p.timer = 1 + p.seed * 3.5; }
      else if (S.away < 160) { const q = path.at(P.pts[p.home][3]); let a = q.heading + Math.PI - P.side * 0.5 - p.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); p.heading += a * Math.min(1, dt * 1.6); } continue;
    }
    if (p.mode === 'board') {
      if (!S.open && p.stage < 2) { const c = P.pts[p.home]; [p.tx, p.ty, p.th] = c; p.mode = 'come'; continue; }
      if (p.stage === 0) { if ((p.timer -= dt) > 0) continue; if (walk(p, dt, 1.25)) { const n = net.path(P.track).project(p.x, p.y, 8); if (n) { const q = path.at(n.s); p.tx = q.x + Math.sin(q.heading) * P.side * 0.7; p.ty = q.y - Math.cos(q.heading) * P.side * 0.7; p.th = q.h + 0.82; } p.stage = 2; } }
      else if (walk(p, dt)) { p.mode = 'gone'; p.stage = 0; p.timer = 15 + p.seed * 80; if (S.at) boarded?.(p, S.at); }
    }
  }
}
const doorsOf = (t: TrainPose): number[] => (t.spec.units === 2 ? [...DOORS, ...DOORS.map((d) => d + 53.43)] : DOORS);
function nearestSpot(P: Peron, s: number): number[] { let b = P.pts[0], d = 1e9; for (const q of P.pts) { const e = Math.abs(q[3] - s) + Math.abs(Math.abs(q[4]) - 3.2) * 2; if (e < d) { d = e; b = q; } } return b; }
function cross(p: Person, net: TrackNetwork, trains: TrainPose[], dt: number, near?: (x: number, y: number) => number): void {
  if (near && near(p.x, p.y) > 500) return; const c = net.crossings.find((q) => q.node === p.node)!, [a, b] = [p.a!, p.b!], onTrack = Math.hypot(p.x - c.x, p.y - c.y) < 4.5, block = trains.some((t) => { const s = t.track === 'out' ? c.km : net.fromKm('in', c.km), d = s - t.s; return d > -60 && d < 190; });
  const to = p.stage ? a : b; p.tx = to[0]; p.ty = to[1]; if (p.timer > 0) { p.timer -= dt; p.amp = 0; return; } if (block && !onTrack) { p.amp = 0; return; } if (walk(p, dt)) { p.stage = 1 - p.stage; p.timer = 6 + p.seed * 30; }
}

const _m = new Matrix4(), _c = new Matrix4(), _q = new Quaternion(), tilt = new Quaternion(), _e = new Euler(), _p = new Vector3(), _s = new Vector3(), UP = new Vector3(0, 1, 0);
interface Look { body: Body; x: number; y: number; h: number; heading: number; v: number }
/** kocsi kerete a pályán, ahogy a TrainView számolja */
const carAt = (net: TrackNetwork, t: TrainPose, k: number, m: Matrix4): Matrix4 => { const c = liveTrain(t.id)?.cars[k]; return c ? m.copy(c.matrix) : carMatrix(net.path(t.track), t.s - t.dir * (k + 0.5) * MXA.carLength, t.dir, CONSIST[k % 3].reversed, m); };
export function peopleDynamics(w: DynWorld): DynamicDef[] {
  let people: Person[] = [], perons: Peron[] = [], crowd: Crowd | null = null, riders = new Map<string, { r: Riders; units: number }>(); const looks = new Map<string, Look>(), d = drive();
  return [{
    id: 'elet-emberek', x: 0, y: 0, h: 0, radius: 1e9,
    build: () => {
      const g = new Group(); loadPeople(document.baseURI).then((geo) => { crowd = new Crowd(geo, 520); g.add(crowd.group); }).catch((e) => console.error('utasmodell:', e));
      fetch(new URL('data/perons.json', document.baseURI)).then((r) => r.json()).then((q: Peron[]) => { perons = q; people = spawnPeople(q, w.net, (x, y) => w.ground.heightAt(x, y)); }).catch((e) => console.error('utasok:', e)); return g;
    },
    update: (o, { dt, sim }) => {
      const root = o.parent!, ox = -root.position.x, oh = -root.position.y, oz = -root.position.z, eye = w.eye ?? { x: ox, y: oh, z: oz }; o.position.set(ox, oh, oz); const near = (x: number, y: number) => Math.hypot(x - eye.x, -y - eye.z);
      // --- a vonatok utasai: a sajátban végig, a többiben csak közelről
      const seen = new Set<string>(), inTrain = (t: TrainPose): Riders | null => { const key = `${t.id}|${t.track}`; seen.add(key); let q = riders.get(key); if (!q || q.units !== t.spec.units) riders.set(key, (q = { r: new Riders(t.spec.units * 3, t.id === 'player' ? 0.42 : 0.35, hash(t.id) % 1000), units: t.spec.units })); return q.r; };
      const all = [sim.player, ...sim.traffic].filter((t) => { const p = w.net.path(t.track).at(t.s - t.dir * t.spec.units * 26); return t === sim.player || near(p.x, p.y) < 170; });
      const sideOf = (t: TrainPose, k: number): number => { const L = t.doorL > 0.6, R = t.doorR > 0.6; if (!L && !R) return 0; return (R ? 1 : -1) * (CONSIST[k % 3].reversed ? -1 : 1); };
      if (dt > 0) stepPeople(people, perons, w.net, sim, dt, near, (p, t) => { const q = riders.get(`${t.id}|${t.track}`)?.r; if (!q || p.door === undefined) return; const i = [...DOORS, ...DOORS.map((v) => v + 53.43)].findIndex((v) => Math.abs(v - p.door!) < 0.01), car = Math.floor(i / 3), rev = CONSIST[car % 3].reversed; q.enter(car, rev ? 2 - (i % 3) : i % 3, sideOf(t, car) || 1, p.kind, p.look); const k = Math.floor(p.seed * 7919 + p.timer) % KINDS, r = rng(hash(p.id, Math.round(p.timer * 10))); p.kind = k; p.look = dress(r, k); });
      if (!crowd) return; crowd.begin();
      for (const p of people) {
        if (p.mode === 'gone') { looks.delete(p.id); continue; } const far = near(p.x, p.y); if (far > 330) { looks.delete(p.id); continue; }
        let L = looks.get(p.id); if (!L) looks.set(p.id, (L = { body: new Body(p.seed * 1000 + 1), x: p.x, y: p.y, h: p.h, heading: p.heading, v: 0 }));
        if (far < 140 || dt === 0) { const s = p.size * SIZE[p.kind], v = dt > 0 ? Math.hypot(p.x - L.x, p.y - L.y) / dt : 0; let a = p.heading - L.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); d.speed = Math.min(3, v) / s; d.turn = dt > 0 ? a / dt : 0; d.act = v > 0.1 ? ACT.auto : p.hobby; d.sit = 0; d.back = 0; d.look = NaN; d.bag = (p.look[6] & 4) !== 0; d.pack = (p.look[6] & 1) !== 0; L.body.step(d, dt); }
        L.x = p.x; L.y = p.y; L.heading = p.heading;
        _p.set(p.x - ox, p.h - oh, -p.y - oz); _q.setFromAxisAngle(UP, headingToRotY(p.heading) + Math.PI); crowd.put(p.kind, Math.hypot(far, p.h - eye.y), p.look, L.body, false, _m.compose(_p, _q, _s.setScalar(p.size)));
      }
      for (const t of all) {
        const R = inTrain(t)!, cars = t.spec.units * 3, mine = t === sim.player; if (dt > 0) R.step(dt, (k) => sideOf(t, k), (q) => { if (mine) alight(q, t); });
        for (let k = 0; k < cars; k++) {
          carAt(w.net, t, k, _c); const e = _c.elements, dx = eye.x - e[12], dy = eye.y - e[13], dz = eye.z - e[14], lx = dx * e[0] + dy * e[1] + dz * e[2], lz = dx * e[8] + dy * e[9] + dz * e[10], out = Math.hypot(dx, dy, dz); if (out > 120) continue;
          const cab = mine && k === 0 && Math.abs(lx) < 1.3 && lz < -7.3 && lz > -9.2; if (cab) break; // a fülkéből nem látni az utasteret
          const M = _c.clone(); M.elements[12] -= ox; M.elements[13] -= oh; M.elements[14] -= oz;
          { const h = liveTrain(t.id)?.ride, f = CONSIST[k % 3].reversed ? -1 : 1, g = rideGain.value * 1.4; tilt.setFromEuler(_e.set(-(h?.head.x ?? 0) * f * g, 0, -(h?.nod.x ?? 0) * f * g)); } // az állva utazók fékezéskor előre-, ívben kifelé dőlnek
          for (const q of R.list) { if (q.phase === 'off' || q.car !== k) continue; const D = Math.hypot(q.x - lx, q.z - lz); if (D < 0.35) continue; _p.set(q.x, FLOOR_Y, q.z); _q.setFromAxisAngle(UP, q.yaw); if (q.down < 0.5) _q.premultiply(tilt); crowd.put(q.kind, D, q.look, q.body, q.down > 0.5, _m.multiplyMatrices(M, new Matrix4().compose(_p, _q, _s.setScalar(1)))); }
        }
      }
      crowd.end(); for (const k of riders.keys()) if (!seen.has(k)) riders.delete(k);
      function alight(q: Rider, t: TrainPose): void {
        const P = perons.findIndex((p) => p.track === t.track && Math.abs(w.net.path(p.track).data.stops[p.station] - t.s) < 46); if (P < 0) return; const c = people.find((p) => p.peron === P && p.reserve && p.mode === 'gone'); if (!c) return;
        carAt(w.net, t, q.car, _c); _p.set(q.side * 1.25, FLOOR_Y, q.z).applyMatrix4(_c); c.x = _p.x; c.y = -_p.z; c.h = _p.y; const s = w.net.path(t.track).project(c.x, c.y, 12)?.s ?? t.s, f = nearestSpot(perons[P], s + (q.seed - 0.5) * 20); c.tx = f[0]; c.ty = f[1]; c.th = f[2]; c.mode = 'leave'; c.stage = 0; c.kind = q.kind; c.look = q.look; c.heading = w.net.path(t.track).at(s).heading + (perons[P].side * -Math.PI) / 2;
      }
    },
    dispose: () => { crowd?.dispose(); crowd = null; },
  }];
}
registerDynamics(peopleDynamics);
