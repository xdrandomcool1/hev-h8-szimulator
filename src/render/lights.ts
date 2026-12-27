// Nap (3 árnyékfokozat) és az éjszakai lámpakészlet. A fényforrások SZÁMA állandó: ha változna, minden shadert újra kellene fordítani.
import { Color, DirectionalLight, type Matrix4, type Object3D, type OrthographicCamera, type PerspectiveCamera, PointLight, type Scene, SpotLight, Vector3 } from 'three';
import type { CullPass } from './batch.ts';
import type { Quality } from './quality.ts';

const X = new Vector3(), Y = new Vector3(), Zv = new Vector3(), F = new Vector3(), CT = new Vector3(), UP = new Vector3(0, 1, 0);
const BACK = 900, DEPTH = 1700; // a fokozat közepétől ennyivel a Nap felé kezdődik, és ilyen mély: a magas házak, dombok is vetnek árnyékot

/** Lépcsőzetes napárnyék texelhez rögzítve (abszolút világkoordinátában kerekít, így az origóváltás sem mozdítja). */
export class SunShadows {
  readonly lights: DirectionalLight[] = []; readonly pass: CullPass[] = []; readonly dir = new Vector3(0.4, 0.8, 0.4); updated = [false, false, false];
  private q: Quality; private frame = 0; private last: { c: Vector3; r: number }[] = []; private dirty = true; private R = [1, 1, 1];
  constructor(scene: Scene, q: Quality) {
    this.q = q;
    for (let i = 0; i < 3; i++) {
      const l = new DirectionalLight(0xffffff, 1); l.name = `nap${i}`; l.castShadow = true; l.shadow.mapSize.setScalar(q.shadow[i]); l.shadow.autoUpdate = false; l.shadow.camera.userData.pass = i + 1; l.shadow.camera.near = 0; l.shadow.camera.far = DEPTH;
      this.lights.push(l); this.pass.push({ planes: new Float64Array(24), n: 0 }); this.last.push({ c: new Vector3(1e9, 0, 0), r: 0 }); scene.add(l, l.target);
    }
  }
  setSun(dir: Vector3, color: Color, intensity: number): void { if (dir.distanceToSquared(this.dir) > 1e-7) { this.dir.copy(dir); this.dirty = true; } for (const l of this.lights) { l.color.copy(color); l.intensity = intensity; } }
  /** Új geometria érkezett vagy ugrás történt: a ritkán frissülő fokozat is készüljön el. */
  invalidate(): void { this.dirty = true; }
  update(eye: Vector3, origin: Vector3, cam: PerspectiveCamera, enabled: boolean): void {
    this.frame++; Zv.copy(this.dir); X.crossVectors(UP, Zv).normalize(); Y.crossVectors(Zv, X); cam.getWorldDirection(F);
    const th = Math.tan((cam.fov * Math.PI) / 360), k = Math.hypot(th, th * cam.aspect), on = enabled && this.lights[0].intensity > 0;
    for (let i = 0; i < 3; i++) {
      const f = this.q.cascades[i], c = Math.min(f, (f * (1 + k * k)) / 2), r = Math.ceil(Math.hypot(k * f, f - c) * 1.12 * 4) / 4, l = this.lights[i], p = this.pass[i], L = this.last[i];
      CT.copy(eye).addScaledVector(F, c); const need = this.dirty || L.r !== r || i === 0 || (i === 1 ? true : this.frame % this.q.farEvery === 0 && CT.distanceTo(L.c) > 1) || CT.distanceTo(L.c) > r * 0.12;
      this.updated[i] = on && need; p.n = 0; l.shadow.needsUpdate = false;
      if (on && need) {
        L.c.copy(CT); L.r = r; this.R[i] = r; const px = (2 * r) / this.q.shadow[i], a = Math.round(CT.dot(X) / px) * px, b = Math.round(CT.dot(Y) / px) * px, d = Math.round(CT.dot(Zv)); // abszolút síkban kerekítve
        CT.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(Zv, d); L.c.copy(eye).addScaledVector(F, c); l.userData.centre = CT.clone();
        const s = l.shadow.camera as OrthographicCamera; if (s.right !== r) { s.left = s.bottom = -r; s.right = s.top = r; s.updateProjectionMatrix(); }
        l.shadow.normalBias = px * 1.4; l.shadow.bias = -(px * 0.35) / DEPTH; l.shadow.needsUpdate = true;
        const P = p.planes, m = 1; p.n = 5; [[X, 1], [X, -1], [Y, 1], [Y, -1]].forEach(([v, sg], j) => { const n = v as Vector3, q = sg as number; P[j * 4] = n.x * q; P[j * 4 + 1] = n.y * q; P[j * 4 + 2] = n.z * q; P[j * 4 + 3] = r + m - q * CT.dot(n); }); P[16] = Zv.x; P[17] = Zv.y; P[18] = Zv.z; P[19] = DEPTH - BACK - CT.dot(Zv);
      }
      const w = l.userData.centre as Vector3 | undefined; if (w && this.updated[i]) { l.target.position.copy(w).sub(origin); l.position.copy(l.target.position).addScaledVector(Zv, BACK); }
    }
    if (on) this.dirty = false;
  }
}

export interface Lamp { x: number; y: number; z: number; /** three-világkoordináta */ color: number; intensity: number; range: number }
/** Éjszakai fények: a legközelebbi néhány lámpa valódi pontfény, a járműlámpa egy közös reflektor. */
export class LampSet {
  readonly head: SpotLight; readonly pool: PointLight[] = []; private groups = new Map<string, Lamp[]>(); private assigned: (Lamp | null)[] = []; private level: number[] = []; private t = 0; private c = new Color();
  /** a játékos vonatának fényszórója: hely és irány világkoordinátában, erő 0..1; a jármű-munkás vagy a játék állítja */
  readonly headlight = { on: 0, position: new Vector3(), direction: new Vector3(0, 0, -1) };
  constructor(scene: Scene, q: Quality) {
    this.head = new SpotLight(0xfff0d0, 0, 260, 0.34, 0.75, 1.35); this.head.name = 'fényszóró'; scene.add(this.head, this.head.target);
    for (let i = 0; i < q.lamps; i++) { const l = new PointLight(0xffffff, 0, 20, 1.6); l.name = `lámpa${i}`; this.pool.push(l); this.assigned.push(null); this.level.push(0); scene.add(l); }
  }
  add(id: string, lamps: Lamp[]): void { if (lamps.length) { this.groups.set(id, lamps); this.ver++; } }
  remove(id: string): void { if (this.groups.delete(id)) this.ver++; }
  private ver = 0;
  /** az összes betöltött lámpa (a fénypontréteghez) */
  *all(): Iterable<Lamp> { for (const g of this.groups.values()) yield* g; }
  /** változásszámláló: darab be- és kitöltésekor nő */
  get version(): number { return this.ver; }
  update(eye: Vector3, origin: Vector3, night: number, dt: number): void {
    const h = this.headlight, lit = night > 0.02; this.head.intensity = h.on * (lit ? 1500 * night : 0); /* mindig látható: a fényforrások száma nem változhat, különben minden shader újrafordul (a nappali költséget a hevLit ág spórolja meg) */ this.head.position.copy(h.position).sub(origin); this.head.target.position.copy(this.head.position).addScaledVector(h.direction, 50);
    this.t -= dt; if (lit && this.t <= 0) {
      this.t = 0.25; const best: { l: Lamp; d: number }[] = [];
      for (const g of this.groups.values()) for (const l of g) { const d = (l.x - eye.x) ** 2 + (l.y - eye.y) ** 2 + (l.z - eye.z) ** 2; if (d > 14400) continue; if (best.length < this.pool.length || d < best[best.length - 1].d) { best.push({ l, d }); best.sort((a, b) => a.d - b.d); if (best.length > this.pool.length) best.pop(); } }
      const want = new Set(best.map((b) => b.l)); // aki marad, a helyén marad; az új csak kialudt helyre kerül, így nincs villanás
      for (let i = 0; i < this.pool.length; i++) { const a = this.assigned[i]; if (a && want.has(a)) want.delete(a); else if (this.level[i] <= 0.01) { const n = want.values().next().value; if (n) { want.delete(n); this.assigned[i] = n; this.level[i] = 0; } } }
      this.keep = new Set(best.map((b) => b.l));
    }
    for (let i = 0; i < this.pool.length; i++) { const l = this.pool[i], a = this.assigned[i], up = a !== null && this.keep.has(a) && lit; this.level[i] = Math.max(0, Math.min(1, this.level[i] + (up ? dt : -dt) * 2.5)); l.intensity = a ? this.level[i] * a.intensity * night * 58 : 0; if (a) { l.position.set(a.x, a.y, a.z).sub(origin); l.distance = a.range; l.color.copy(this.c.setHex(a.color)); } if (!up && this.level[i] === 0) this.assigned[i] = null; }
  }
  private keep = new Set<Lamp>();
}
/** Jármű kerete → fényszóró helye és iránya. */
export function headlightFrom(o: Object3D | Matrix4, out: LampSet['headlight'], x = 0, y = 1.32, z = -8.95): void { const m = (o as Object3D).isObject3D ? (o as Object3D).matrix : (o as Matrix4); out.position.set(x, y, z).applyMatrix4(m); out.direction.set(0, -0.035, -1).transformDirection(m); }
