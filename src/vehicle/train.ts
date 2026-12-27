// Szerelvény megjelenítése: 1–2 kisegység (M+P+M). Egy kisegység egyetlen csontozott test részletességi fokozatonként: a kocsik, forgóvázak, kerekek,
// ajtók és az áramszedő merev csontok, ezért anyagonként egy rajzolási hívás elég. A geometriát és az anyagokat minden vonat közösen használja.
import { type BufferGeometry, DetachedBindMode, Group, LOD, type Material, Matrix4, type Object3D, Skeleton, SkinnedMesh, type Texture } from 'three';
import type { ConsistSpec, TrainPose } from '../core/types.ts';
import type { TrackNetwork, TrackPath } from '../core/track.ts';
import { CONSIST, MXA } from './dims.ts';
import { type CarRide, TrainRide } from '../sim/ride.ts';
import { drawDecals, type DecalSpec } from './decals.ts';
import { decal, fabric, floor, glass, lamp, shadowOnly, solid } from './materials.ts';
import { BONE, BONES, type ModelExtras, parseGlb, type RawModel, unitGeometry } from './model.ts';

/** részletességi határok, m (a kisegység közepétől) */
export const LOD_NEAR = 75, LOD_MID = 330, LOD_FAR = 6000;
const LODS = ['0', '1', '2'] as const, MATS = ['solid', 'fabric', 'floor', 'decal', 'lamp', 'glass'] as const;
let raw: RawModel | null = null; const geos = new Map<string, BufferGeometry | null>();

export async function loadTrainAssets(): Promise<void> {
  if (raw) return;
  const r = await fetch(`${import.meta.env.BASE_URL}models/mxa.glb`); if (!r.ok) throw new Error(`mxa.glb: ${r.status}`);
  useModel(parseGlb(await r.arrayBuffer()));
}
export function useModel(m: RawModel): void { raw = m; for (const l of LODS) for (const k of MATS) geos.set(l + k, unitGeometry(m, l, k)); geos.set('sshadow', unitGeometry(m, 's', 'shadow')); }

/** Az első M, a P és a hátsó M pályaszáma egységenként. Két szám/egység esetén a P száma ismeretlen, nem írunk ki semmit. */
export function unitNumbers(s: ConsistSpec, u: number): [string, string, string] {
  const n = s.numbers, per = Math.floor(n.length / s.units);
  if (per >= 3) return [n[u * per], n[u * per + 1], n[u * per + 2]];
  if (per === 2) return [n[u * 2], '', n[u * 2 + 1]];
  const a = Number(n[0] ?? 911) + u * 2; return [n[u * 2] ?? String(a), '', n[u * 2 + 1] ?? String(a + 1)]; // hiányos lista: páronként folytatva
}

class Bones extends Skeleton { constructor(n: number) { super(Array.from({ length: n }, () => undefined as never), Array.from({ length: n }, () => new Matrix4())); } override update(): void { if (this.boneTexture) this.boneTexture.needsUpdate = true; } }
const A = new Matrix4(), B = new Matrix4(), I = new Matrix4(), ZERO = new Matrix4().makeScale(0, 0, 0), T = new Matrix4(), RX = new Matrix4();
const trans = (x: number, y: number, z: number) => T.makeTranslation(x, y, z);

/** a kocsimozgás erőssége: 0 = kikapcsolva (beállítás), 1 = teljes */
export const rideGain = { value: 1 };
/** a rugózás középpontja a sínkorona felett, m */
const PIVOT_Y = 0.75, S1 = new Matrix4(), S2 = new Matrix4();
/** A szekrény elmozdulása a kocsi saját keretében; f: 1, ha a kocsi eleje a növekvő s felé néz. */
export function swayMatrix(r: CarRide, f: number, m: Matrix4): Matrix4 {
  const g = rideGain.value; m.makeTranslation(r.side.x * f * g, PIVOT_Y + r.heave.x * g, 0); m.multiply(S1.makeRotationZ(-r.roll.x * f * g)).multiply(S1.makeRotationX(-r.pitch.x * f * g)); return m.multiply(S1.makeTranslation(0, -PIVOT_Y, 0));
}
/** az élő vonatok kocsiszekrényei azonosító szerint: az utasok ezekhez kapcsolódnak, így együtt mozognak a kocsival */
const LIVE = new Map<string, TrainView>();
export const liveTrain = (id: string): TrainView | undefined => LIVE.get(id);

class Unit {
  readonly lod = new LOD(); readonly bones = new Bones(BONES * 3); readonly lamps = new Float32Array(9); private meshes: { m: SkinnedMesh; k: string }[] = []; private tex!: Texture; private key = ''; private light: boolean | null = null; private scale: number; private lampMat = lamp(this.lamps); private decalMat: Material | null = null;
  constructor(scale: number) {
    this.scale = scale; this.lod.matrixAutoUpdate = false; this.lod.name = 'mxa-kisegyseg'; const sh = shadowOnly();
    const add = (g: Group, geo: BufferGeometry | null | undefined, k: string, mat: Material, order = 0) => { if (!geo) return; const m = new SkinnedMesh(geo, mat); m.bindMode = DetachedBindMode; m.skeleton = this.bones; m.boundingSphere = geo.boundingSphere; m.castShadow = k === 'shadow'; m.receiveShadow = k !== 'shadow' && k !== 'glass'; m.renderOrder = order; m.matrixAutoUpdate = false; m.name = `mxa-${k}`; g.add(m); if (k !== 'shadow') this.meshes.push({ m, k }); };
    LODS.forEach((l, i) => { const g = new Group(); g.matrixAutoUpdate = false; for (const k of MATS) add(g, geos.get(l + k), k, k === 'lamp' ? this.lampMat : glass(), k === 'decal' ? 1 : k === 'glass' ? 2 : 0); if (i < 2) add(g, geos.get('sshadow'), 'shadow', sh); this.lod.addLevel(g, [0, LOD_NEAR, LOD_MID][i], 0.04); });
    this.lod.addLevel(new Group(), LOD_FAR);
  }
  look(s: DecalSpec, light: boolean): void {
    const key = `${s.livery}|${s.numbers}|${s.destination}`; if (key === this.key && light === this.light) return;
    if (key !== this.key) this.tex = drawDecals(s, this.scale, this.tex as never);
    if (light !== this.light) { this.decalMat?.dispose(); this.decalMat = decal(this.tex, light); }
    this.key = key; this.light = light;
    const by: Record<string, Material> = { solid: solid(s.livery, light), fabric: fabric(light), floor: floor(light), decal: this.decalMat!, lamp: this.lampMat, glass: glass() };
    for (const { m, k } of this.meshes) m.material = by[k];
  }
  set(car: number, bone: number, m: Matrix4): void { m.toArray(this.bones.boneMatrices!, (car * BONES + bone) * 16); }
  dispose(): void { this.tex?.dispose(); this.decalMat?.dispose(); this.lampMat.dispose(); this.bones.dispose(); }
}

export class TrainView {
  /** a világgyökér gyereke, abszolút világkoordinátákkal */
  readonly root = new Group();
  /** a vezető kocsi kerete (menetirány szerinti első M kocsi), ehhez kapcsolódik a fülke és a kamera */
  readonly leadCar: Object3D; readonly cars: Object3D[] = []; /** a vezető kocsi helye a pályán, a rugózás nélkül (külső kamerához) */ readonly leadRail = new Matrix4(); readonly ride: TrainRide; private id: string;
  readonly units: Unit[] = [];
  private net: TrackNetwork; private cab = false; private M = Array.from({ length: 3 }, () => new Matrix4());
  constructor(net: TrackNetwork, pose: TrainPose) {
    this.net = net; this.id = pose.id; this.root.name = `vonat-${pose.id}`; this.ride = new TrainRide(net, pose.track, pose.spec.units * CONSIST.length); LIVE.set(pose.id, this);
    for (let u = 0; u < pose.spec.units; u++) { const q = new Unit(pose.id === 'player' ? 1 : 0.5); this.units.push(q); this.root.add(q.lod); }
    for (let i = 0; i < pose.spec.units * CONSIST.length; i++) { const g = new Group(); g.matrixAutoUpdate = false; g.name = `kocsi${i}`; this.cars.push(g); this.root.add(g); }
    this.leadCar = this.cars[0]; this.update(pose, 0);
  }
  /**
   * Fülkenézetben a vezető kocsi azon részei tűnnek el, amelyeket a fülkemodell rajzol: a kívülről látszó egyszerű fülkebelső, az ablaktörlő, a szélvédő és a fülke
   * oldalablakainak üvege. A külső lemezek egyoldalasak (belülről nem látszanak), a tükör és a szekrény külseje megmarad.
   */
  setCabView(on: boolean): void { this.cab = on; }
  update(p: TrainPose, dt: number): void {
    this.ride.step(dt, p.s, p.dir, p.speed);
    const path = this.net.path(p.track), x = raw!.extras, n = CONSIST.length, U = this.units.length;
    for (let u = 0; u < U; u++) {
      const q = this.units[u]; q.look({ livery: p.spec.livery, numbers: unitNumbers(p.spec, u), destination: p.destination }, p.interiorLight);
      for (let i = 0; i < n; i++) {
        const k = u * n + i, c = p.s - p.dir * (k + 0.5) * MXA.carLength; carMatrix(path, c, p.dir, CONSIST[i].reversed, this.M[i]); if (!k) this.leadRail.copy(this.M[i]); this.M[i].multiply(swayMatrix(this.ride.cars[k], p.dir * (CONSIST[i].reversed ? -1 : 1), S2)); this.cars[k].matrix.copy(this.M[i]); this.cars[k].matrixWorldNeedsUpdate = true;
      }
      q.lod.matrix.copy(this.M[1]); q.lod.matrixWorldNeedsUpdate = true; I.copy(this.M[1]).invert();
      for (let i = 0; i < n; i++) this.carBones(q, i, path, p, p.s - p.dir * (u * n + i + 0.5) * MXA.carLength, CONSIST[i].reversed, x, u === 0 && i === 0 && this.cab, this.ride.cars[u * n + i].heave.x * rideGain.value);
      const L = q.lamps, first = u === 0, last = u === U - 1; L[0] = first ? [0, 2.6, 9][p.headlight] : 0; L[7] = 0; L[1] = 0; L[8] = last && p.tail ? 4 : 0; L[2] = p.interiorLight ? 1.5 : 0; L[3] = p.doorL > 0.01 || p.doorR > 0.01 ? 1.6 : 0; L[4] = p.brakeLamp ? 1.5 : 0; L[5] = p.parkingBrake ? 1.8 : 0; L[6] = 0;
    }
  }
  private carBones(q: Unit, car: number, path: TrackPath, p: TrainPose, sc: number, rev: boolean, x: ModelExtras, hideCab: boolean, heave: number): void {
    const C = A.multiplyMatrices(I, this.M[car]); q.set(car, BONE.body, C); q.set(car, BONE.cab, hideCab ? ZERO : C);
    const f = p.dir * (rev ? -1 : 1), roll = (-(p.s * p.dir) / x.wheelRadius) * (rev ? -1 : 1);
    for (const [e, bg, w1, w2] of [[1, BONE.bogieA, BONE.wheelA1, BONE.wheelA2], [-1, BONE.bogieB, BONE.wheelB1, BONE.wheelB2]] as const) {
      const W = B.multiplyMatrices(I, chordMatrix(path, sc + f * e * x.bogie, x.wheelbase / 2, f, RX)); q.set(car, bg, W);
      for (const [w, z] of [[w1, -x.wheelbase / 2], [w2, x.wheelbase / 2]]) { RX.makeRotationX(roll % (Math.PI * 2)); RX.elements[13] = x.wheelRadius; RX.elements[14] = z; q.set(car, w, RX.premultiply(W)); }
    }
    // ajtók: a menetirány szerinti bal oldal a megfordított kocsinál a kocsi saját jobb oldala
    const l = (rev ? p.doorR : p.doorL) * x.doorTravel, r = (rev ? p.doorL : p.doorR) * x.doorTravel;
    for (const [b, d] of [[BONE.doorL0, -l], [BONE.doorL1, l], [BONE.doorR0, -r], [BONE.doorR1, r]]) q.set(car, b, RX.multiplyMatrices(C, trans(0, 0, d)));
    if (car === 1) {
      const P = x.panto, k = pantoPose(P, p.panto, (this.net.contactHeight?.(this.net.toKm(p.track, sc - f * P.z)) ?? PANTO_WORK_Y) - heave); // a vezeték magassága az áramszedő helyén
      for (const [low, up, s] of [[BONE.pantoLowA, BONE.pantoUpA, -1], [BONE.pantoLowB, BONE.pantoUpB, 1]]) {
        q.set(car, low, arm(C, P.y, P.z + s * P.base, s, k.low)); q.set(car, up, arm(C, P.y + k.kneeY, P.z + s * k.kneeZ, s, k.up));
      }
      q.set(car, BONE.pantoHead, RX.multiplyMatrices(C, trans(0, P.y + k.headY, P.z)));
    }
  }
  dispose(): void { if (LIVE.get(this.id) === this) LIVE.delete(this.id); this.root.removeFromParent(); for (const u of this.units) u.dispose(); }
}
/** kar csontja: a helyi +Z tengely a kar iránya, a szög a vízszinteshez képest felfelé; s = -1: a kar előre néz */
function arm(car: Matrix4, y: number, z: number, s: number, ang: number): Matrix4 { const c = Math.cos(ang), n = Math.sin(ang); return RX.multiplyMatrices(car, T.set(s, 0, 0, 0, 0, c, n, y, 0, -n * s, c * s, z, 0, 0, 0, 1)); }

/** munkahelyzet: a csúszóbetét teteje a sínkorona felett (m), ha a pálya nem ad vezetékmagasságot; C, a 2023-10-04-i M0-fotó arányából */
export const PANTO_WORK_Y = 5.5;
/** Az áramszedő karjainak helyzete; t: 0 = leeresztve, 1 = munkavezetéken. A fej magasságából oldja meg az alsó kar szögét. */
export function pantoPose(P: ModelExtras['panto'], t: number, workY = PANTO_WORK_Y): { low: number; up: number; kneeY: number; kneeZ: number; headY: number } {
  const headY = (a: number) => { const kz = P.base + P.l1 * Math.cos(a) - P.head; return P.l1 * Math.sin(a) + Math.sqrt(Math.max(0, P.l2 ** 2 - kz * kz)); };
  let lo = (3 * Math.PI) / 180, hi = 1.5; const h0 = headY(lo), h = h0 + (Math.max(4.2, Math.min(5.9, workY)) - P.y - P.headTop - h0) * Math.max(0, Math.min(1, t));
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (headY(m) < h) lo = m; else hi = m; }
  const kneeY = P.l1 * Math.sin(lo), kneeZ = P.base + P.l1 * Math.cos(lo), y = headY(lo); return { low: lo, up: Math.atan2(y - kneeY, P.head - kneeZ), kneeY, kneeZ, headY: y };
}
/** Kocsi helyzete a két forgócsap alapján (húr a pályán). */
export function carMatrix(path: TrackPath, sCentre: number, dir: 1 | -1, reversed: boolean, m: Matrix4): Matrix4 { return chordMatrix(path, sCentre, MXA.bogieDistance / 2, dir * (reversed ? -1 : 1), m); }
/** Merev test kerete a pálya két pontjára (s ± h) illesztve; f = 1, ha a test eleje a növekvő s felé néz. */
export function chordMatrix(path: TrackPath, s: number, h: number, f: number, m: Matrix4): Matrix4 {
  const a = path.at(s + f * h), ax = a.x, ay = a.y, ah = a.h, ac = a.cant, b = path.at(s - f * h);
  const dx = ax - b.x, dy = ay - b.y, dh = ah - b.h, L = Math.hypot(dx, dy, dh), hx = dx / L, hy = dy / L, hh = dh / L, l2 = Math.hypot(hx, hy);
  // előre = (hx, hh, -hy); jobbra vízszintes; túlemelés a jobbra-tengely dőléseként
  const roll = -((ac + b.cant) / 2 / MXA.gauge) * f, cr = Math.cos(roll), sr = Math.sin(roll);
  const rx = hy / l2, rz = hx / l2, ux = -hh * hx / l2, uy = l2, uz = hh * hy / l2;
  const Rx = rx * cr - ux * sr, Ry = -uy * sr, Rz = rz * cr - uz * sr, Ux = ux * cr + rx * sr, Uy = uy * cr, Uz = uz * cr + rz * sr;
  return m.set(Rx, Ux, -hx, (ax + b.x) / 2, Ry, Uy, -hh, (ah + b.h) / 2, Rz, Uz, hy, -(ay + b.y) / 2, 0, 0, 0, 1);
}
