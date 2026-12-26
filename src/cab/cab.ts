// Vezetőfülke: modell, mozgó kezelőszervek, élő műszerek, saját napárnyék, üveg, tükör. A geometriát a tools/blender/cab.py készíti; leírás: docs/FULKE.md.
import {
  Bone, Box3, Color, DepthTexture, DirectionalLight, DoubleSide, Group, HemisphereLight, AmbientLight, type Light, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, type Object3D, OrthographicCamera, PlaneGeometry, Ray, RedFormat, Scene, Skeleton, SkinnedMesh,
  UnsignedByteType, UnsignedShortType, Vector3, type WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { type ControlId, type Controls, type Indicators, type LampId } from '../sim/contract.ts';
import { CAB } from '../vehicle/dims.ts';
import { type BoneDef, type CabAssets, cabAssets, geometry } from './assets.ts';
import { CabDisplay } from './display.ts';
import { ControlLogic, controlDef } from './logic.ts';
import { cabMaterial, cabUniforms, type CabUniforms, glassMaterial, mirrorMaterial } from './material.ts';

export { loadCabAssets, setCabAssets } from './assets.ts';
const RAD = Math.PI / 180, SHADOW = 1536;
interface Node { def: BoneDef; bone: Bone; id: ControlId | null; rest: Matrix4; axis: Vector3; cur: number; target: number; rate: number }
export interface CabHit { id: ControlId; object: Object3D; label: string }
export interface CabHover extends CabHit { /** a mostani állás neve */ state: string; /** a kezelőszerv közepe a világgyökér terében (feliratozáshoz) */ anchor: Vector3 }

/** A csontok mátrixát a fülke saját keretében számolja, így a nagy világkoordináták nem rontják a pontosságot. */
class CabSkeleton extends Skeleton { override update(): void { for (let i = 0; i < this.bones.length; i++) M1.multiplyMatrices(this.bones[i].matrix, this.boneInverses[i]).toArray(this.boneMatrices!, i * 16); if (this.boneTexture) this.boneTexture.needsUpdate = true; } }
const M1 = new Matrix4(), M2 = new Matrix4(), V1 = new Vector3(), V2 = new Vector3(), V3 = new Vector3(), TA = new Vector3(), R1 = new Ray(), B1 = new Box3(), C1 = new Color();

export class CabView {
  /** a vezető kocsi keretében (dims.ts), a TrainView.leadCar gyereke lesz */
  readonly root = new Group();
  /** ajánlott szemhely a kocsi keretében, m */
  readonly eye = new Vector3(CAB.eyeX, CAB.eyeY, CAB.eyeZ);
  readonly uniforms: CabUniforms; readonly logic: ControlLogic; readonly meta: CabAssets['json']['meta'];
  /** saját napárnyék és tükör ki/be (minőség) */
  shadows = true; mirrors = true;
  private a: CabAssets; private controls: Controls; private nodes = new Map<string, Node>(); private list: Node[] = []; private skeleton: CabSkeleton; private display: CabDisplay | null = null; private lampLevel = new Float32Array(16); private tris = new Map<string, Float32Array>();
  private renderer: WebGLRenderer | null = null; private scene: Object3D | null = null; private sh: { rt: WebGLRenderTarget; scene: Scene; cam: OrthographicCamera } | null = null; private shDir = new Vector3(); private shDirty = true; private lights: { sun: DirectionalLight | null; hemi: HemisphereLight[]; amb: AmbientLight[]; t: number } = { sun: null, hemi: [], amb: [], t: 0 };
  private fixed: Mesh; private moving: SkinnedMesh; private mirrorMeshes: Mesh[] = []; private dispMat: MeshBasicMaterial; private instr = 0; private cabLight = 0; private wiperPhase = 0; private gaugeVal = new Map<string, number>(); shadowRenders = 0;

  constructor(controls: Controls, a: CabAssets = cabAssets()) {
    this.a = a; this.controls = controls; this.logic = new ControlLogic(controls); this.meta = a.json.meta; this.root.name = 'fulke'; const u = this.uniforms = cabUniforms(a);
    const rig = new Group(); rig.name = 'fulke-csontok'; const inv: Matrix4[] = [], bones: Bone[] = [];
    for (const d of a.json.bones) {
      const b = new Bone(); b.name = d.name; b.matrixAutoUpdate = false; const rest = new Matrix4().fromArray(d.m); b.matrix.copy(rest); rig.add(b); bones.push(b); inv.push(rest.clone().invert());
      const id = d.name.startsWith('ctl_') ? (d.name.slice(4) as ControlId) : null, kind = id ? controlDef(id)?.kind : undefined;
      const n: Node = { def: d, bone: b, id, rest, axis: new Vector3().fromArray(d.axis ?? [0, 1, 0]), cur: NaN, target: 0, rate: id === 'rolo' ? 5 : kind === 'toggle' || id === 'fenyszoro' ? 30 : kind === 'button' ? 28 : kind === 'rotary' ? 18 : 13 }; this.nodes.set(d.name, n); this.list.push(n);
    }
    this.skeleton = new CabSkeleton(bones, inv); this.root.add(rig);
    this.fixed = new Mesh(geometry(a, 'fix'), cabMaterial(a, u, false)); this.fixed.name = 'fulke-fix'; this.root.add(this.fixed);
    const g = geometry(a, 'mozgo'); this.moving = new SkinnedMesh(g, cabMaterial(a, u, true)); this.moving.name = 'fulke-mozgo'; this.moving.bindMode = 'detached'; this.moving.bind(this.skeleton, new Matrix4()); this.moving.frustumCulled = false; this.root.add(this.moving);
    this.dispMat = new MeshBasicMaterial({ color: 0xffffff }); this.dispMat.name = 'fulke-kijelzo'; const disp = new Mesh(geometry(a, 'kijelzo'), this.dispMat); disp.name = 'fulke-kijelzo'; this.root.add(disp);
    if (typeof document !== 'undefined') { this.display = new CabDisplay(); this.dispMat.map = this.display.texture; }
    const glass = new Mesh(geometry(a, 'uveg'), glassMaterial(u)); glass.name = 'fulke-uveg'; glass.renderOrder = 20; this.root.add(glass);
    for (const m of a.json.mirrors) { const mat = mirrorMaterial(u, m.side), q = new Mesh(new PlaneGeometry(m.w, m.h), mat); q.name = m.side < 0 ? 'tukor_bal' : 'tukor_jobb'; q.matrixAutoUpdate = false; q.matrix.fromArray(m.m); mat.uniforms.uMirrorPos = { value: q.matrix }; this.mirrorMeshes.push(q); this.root.add(q); }
    this.fixed.onBeforeRender = (r, s) => { this.renderer = r as WebGLRenderer; this.scene = s; };
    this.root.traverse((o) => { o.castShadow = o.receiveShadow = false; if (o !== this.root && !(o instanceof Bone) && !this.mirrorMeshes.includes(o as Mesh)) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
    this.buildPick(); for (const n of this.list) this.settle(n);
  }

  // ------------------------------------------------------------ állapot
  /** műszerek, lámpák, karok a pillanatnyi állapot szerint */
  update(ind: Indicators, dt: number): void {
    const u = this.uniforms, c = this.controls; u.uTime.value = (u.uTime.value + dt) % 3600; let moved = false;
    for (const n of this.list) if (n.id && n.def.vals) n.target = n.def.vals[Math.min(c.get(n.id), n.def.vals.length - 1)]; else if (n.def.name === 'rolo_vaszon') n.target = this.nodes.get('ctl_rolo')!.target;
    // műszerek: a mutató tehetetlensége egyszerű elsőrendű szűrő
    for (const [name, g] of Object.entries(this.meta.gauges)) {
      const n = this.nodes.get(name); if (!n) continue; const raw = Math.abs((ind as unknown as Record<string, number>)[g.ind] ?? 0) * (g.k ?? 1), x = Math.max(0, Math.min(1.03, raw / g.max)), old = this.gaugeVal.get(name) ?? x, v = old + (x - old) * (dt > 0 ? 1 - Math.exp(-dt * 6) : 1);
      this.gaugeVal.set(name, v); n.target = n.cur = n.def.type === 'slide' ? -0.092 * v : 135 - 270 * v; this.pose(n);
    }
    const wn = this.nodes.get('torlo'); if (wn) { const sw = wn.def.sweep!, on = c.get('ablaktorlo') > 0; if (on || this.wiperPhase % 1 > 1e-4) { const p = this.wiperPhase + dt / 1.7; this.wiperPhase = !on && Math.floor(p) > Math.floor(this.wiperPhase) ? 0 : p % 1; } wn.cur = sw[0] + (sw[1] - sw[0]) * (0.5 - 0.5 * Math.cos(this.wiperPhase * 2 * Math.PI)); this.pose(wn); u.uWipe.value = on ? 1 : 0; }
    for (const n of this.list) { if (!n.def.vals && n.def.name !== 'rolo_vaszon') continue; if (n.cur === n.target) continue; const k = dt > 0 ? 1 - Math.exp(-dt * n.rate) : 1; n.cur += (n.target - n.cur) * k; if (Math.abs(n.cur - n.target) < (n.def.type === 'rot' ? 0.05 : 2e-5)) n.cur = n.target; this.pose(n); moved = true; }
    if (moved) this.shDirty = true;
    u.uBlind.value = 2.72 - (this.nodes.get('ctl_rolo')?.cur ?? 0) - 0.005;
    // lámpák, világítás
    const ease = dt > 0 ? 1 - Math.exp(-dt * 14) : 1; for (const [id, i] of Object.entries(this.meta.lamps)) { this.lampLevel[i] += ((ind.lamps[id as LampId] ? 1 : 0) - this.lampLevel[i]) * ease; u.uLamp.value[i] = this.lampLevel[i]; }
    const e2 = dt > 0 ? 1 - Math.exp(-dt * 9) : 1; this.instr += ((c.get('muszerfeny') ? 1 : 0) - this.instr) * e2; this.cabLight += ((c.get('fulkefeny') ? 1 : 0) - this.cabLight) * e2;
    u.uOdo.value = ind.odometerM % 4096; u.uDoors.value.set(ind.lamps.ajto_nyitva_bal ? 1 : 0, ind.lamps.ajto_nyitva_jobb ? 1 : 0, 0);
    this.lighting(dt); this.display?.update(ind, dt, true);
    if (this.renderer && this.root.visible) this.sunShadow(this.renderer);
  }
  private settle(n: Node): void { if (n.def.vals && n.id) n.target = n.def.vals[Math.min(this.controls.get(n.id), n.def.vals.length - 1)]; else if (n.def.name === 'rolo_vaszon') n.target = this.a.json.bones.find((b) => b.name === 'ctl_rolo')!.vals![this.controls.get('rolo')]; else if (n.def.type === 'wiper') n.target = n.def.sweep![0]; n.cur = n.target; this.pose(n); }
  private pose(n: Node): void {
    const d = n.def, b = n.bone; if (d.type === 'rot') M2.makeRotationAxis(n.axis, n.cur * RAD); else if (d.type === 'wiper') M2.makeRotationZ(n.cur * RAD); else if (d.type === 'rolo') { if (n.id) M2.makeTranslation(0, -n.cur, 0); else M2.makeScale(1, n.cur, 1); }
    else if (n.id) M2.makeTranslation(n.axis.x * n.cur, n.axis.y * n.cur, n.axis.z * n.cur); else M2.makeTranslation(0, 0, n.cur);
    b.matrix.multiplyMatrices(n.rest, M2); b.matrixWorldNeedsUpdate = true;
  }

  // ------------------------------------------------------------ fény
  /** A jelenet Napját és égboltját átveszi, a kocsi keretébe forgatva. */
  private lighting(dt: number): void {
    const u = this.uniforms, L = this.lights; this.root.updateWorldMatrix(true, false); const e = this.root.matrixWorld.elements; u.uToCab.value.set(e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]); u.uCabPos.value.copy(this.root.matrixWorld);
    let top: Object3D | null = this.root; while (top.parent) top = top.parent; L.t -= dt;
    if (L.t <= 0 || !L.sun) { L.t = 2; L.sun = null; L.hemi = []; L.amb = []; top.traverse((o) => { const l = o as Light; if (!l.isLight) return; if (l instanceof DirectionalLight) { if (!L.sun) L.sun = l; } else if (l instanceof HemisphereLight) L.hemi.push(l); else if (l instanceof AmbientLight) L.amb.push(l); }); }
    if (L.sun) { V1.copy(L.sun.position).sub(L.sun.target.position).normalize(); u.uSunDir.value.copy(V1).applyMatrix3(u.uToCab.value).normalize(); u.uSun.value.copy(L.sun.color).multiplyScalar(L.sun.intensity); }
    u.uSunOn.value = L.sun && L.sun.intensity > 1e-3 && V1.y > -0.02 ? 1 : 0; if (!u.uSunOn.value) u.uSun.value.setRGB(0, 0, 0);
    if (L.hemi.length || L.amb.length) { u.uSky.value.setRGB(0, 0, 0); u.uGround.value.setRGB(0, 0, 0); for (const h of L.hemi) { u.uSky.value.add(C1.copy(h.color).multiplyScalar(h.intensity)); u.uGround.value.add(C1.copy(h.groundColor).multiplyScalar(h.intensity)); } for (const h of L.amb) { C1.copy(h.color).multiplyScalar(h.intensity); u.uSky.value.add(C1); u.uGround.value.add(C1); } }
    else if (L.sun) { const si = Math.max(u.uSun.value.r, u.uSun.value.g, u.uSun.value.b), k = 0.62 + 0.20 * Math.min(1.15, si / 2.6); u.uSky.value.setRGB(0.88 * k, 0.96 * k, 1.10 * k); u.uGround.value.setRGB(0.28 * k, 0.27 * k, 0.21 * k); }
    u.uCabLamp.value.setRGB(0.9, 0.84, 0.70).multiplyScalar(this.cabLight); const lum = u.uSky.value.g + u.uSun.value.g * 0.1; u.uInstr.value = this.instr * (0.62 - 0.12 * Math.min(1, lum)); const k = 0.35 + 0.65 * Math.min(1, lum / 0.6); this.dispMat.color.setScalar(k);
  }
  /** Napárnyék a fülke saját keretében: csak akkor fut, ha a napirány vagy egy kezelőszerv elmozdult. */
  private sunShadow(r: WebGLRenderer): void {
    const u = this.uniforms; if (!this.shadows || !u.uSunOn.value) return; if (!this.shDirty && this.sh && this.shDir.dot(u.uSunDir.value) > 0.999995) return;
    if (!this.sh) {
      const depth = new DepthTexture(SHADOW, SHADOW, UnsignedShortType); depth.minFilter = depth.magFilter = NearestFilter; const rt = new WebGLRenderTarget(SHADOW, SHADOW, { format: RedFormat, type: UnsignedByteType, depthTexture: depth, generateMipmaps: false }); rt.texture.name = 'fulke-arnyek';
      const scene = new Scene(); scene.matrixWorldAutoUpdate = false; const mat = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false }), a = new Mesh(this.fixed.geometry, mat), b = new SkinnedMesh(this.moving.geometry, mat); b.bindMode = 'detached'; b.bind(this.skeleton, new Matrix4()); a.frustumCulled = b.frustumCulled = false; scene.add(a, b);
      const R = 1.95; this.sh = { rt, scene, cam: new OrthographicCamera(-R, R, R, -R, 0.1, 2 * R + 0.1) }; u.tShadow.value = depth;
    }
    const s = this.sh, c = s.cam, D = u.uSunDir.value; this.shDir.copy(D); this.shDirty = false; V1.set(0, 1.9, -8.12); c.position.copy(V1).addScaledVector(D, 2.0); c.up.set(0, Math.abs(D.y) > 0.98 ? 0 : 1, Math.abs(D.y) > 0.98 ? 1 : 0); c.lookAt(V1); c.updateMatrixWorld(); u.uShadowMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const rt = r.getRenderTarget(), au = r.shadowMap.autoUpdate, ir = r.info.autoReset, ac = r.autoClear; r.shadowMap.autoUpdate = false; r.info.autoReset = false; r.autoClear = true; r.setRenderTarget(s.rt); r.render(s.scene, c); r.setRenderTarget(rt); r.shadowMap.autoUpdate = au; r.info.autoReset = ir; r.autoClear = ac; this.shadowRenders++;
  }

  // ------------------------------------------------------------ egér
  private buildPick(): void {
    const g = this.moving.geometry, p = g.attributes.position.array, b = g.attributes.skinIndex.array, ix = g.index!.array, parts = new Map<number, number[]>(); for (let i = 0; i < ix.length; i += 3) { const k = b[ix[i] * 4]; let L = parts.get(k); if (!L) parts.set(k, (L = [])); L.push(ix[i], ix[i + 1], ix[i + 2]); }
    this.list.forEach((n, i) => { if (!n.id) return; const L = parts.get(i) ?? [], o = new Float32Array(L.length * 3), inv = this.skeleton.boneInverses[i]; L.forEach((v, k) => V1.set(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]).applyMatrix4(inv).toArray(o, k * 3)); this.tris.set(n.def.name, o); });
  }
  private find(ray: Ray): Node | null {
    let best: Node | null = null, bd = 1e9, near: Node | null = null, nd = 1e9;
    for (const n of this.list) {
      if (!n.id) continue; n.bone.updateWorldMatrix(true, false); M1.copy(n.bone.matrixWorld).invert(); const r = R1.copy(ray).applyMatrix4(M1), [lo, hi] = n.def.box, T = this.tris.get(n.def.name)!; V1.fromArray(lo).addScalar(-0.008); V2.fromArray(hi).addScalar(0.008); B1.min.copy(V1); B1.max.copy(V2); if (!r.intersectBox(B1, V3)) continue;
      for (let i = 0; i < T.length; i += 9) { V1.fromArray(T, i); V2.fromArray(T, i + 3); TA.fromArray(T, i + 6); if (r.intersectTriangle(V1, V2, TA, false, V3)) { const d = V3.distanceTo(r.origin); if (d < bd) { bd = d; best = n; } } }
      // közeli találat: kis gomboknál elég a befoglaló környékére kattintani
      V1.fromArray(lo).add(V2.fromArray(hi)).multiplyScalar(0.5); const size = V2.fromArray(hi).sub(TA.fromArray(lo)).length(); if (size < 0.13) { const d = r.distanceToPoint(V1); if (d < nd && d < size * 0.75) { nd = d; near = n; } }
    }
    return best ?? near;
  }
  /** Egérrel eltalált kezelőszerv (világkoordinátás sugár), vagy null. */
  pick(ray: Ray): CabHit | null { const n = this.find(ray); return n?.id ? { id: n.id, object: n.bone, label: controlDef(n.id).label } : null; }
  /** Mint a pick, de ki is emeli a találatot, és megadja a feliratozáshoz a mostani állást és a helyét. null sugár: kiemelés ki. */
  hover(ray: Ray | null): CabHover | null {
    const n = ray ? this.find(ray) : null; this.highlight(n?.id ?? null); if (!n?.id) return null; const d = controlDef(n.id), [lo, hi] = n.def.box; const anchor = new Vector3().fromArray(lo).add(V1.fromArray(hi)).multiplyScalar(0.5).applyMatrix4(n.bone.matrixWorld);
    return { id: n.id, object: n.bone, label: d.label, state: d.positions[this.controls.get(n.id)], anchor };
  }
  highlight(id: ControlId | null): void { this.uniforms.uHi.value = id ? this.list.findIndex((n) => n.id === id) : -1; }
  click(id: ControlId, button = 0): void { this.logic.click(id, button); }
  drag(id: ControlId, dx: number, dy: number): boolean { return this.logic.drag(id, dx, dy); }
  release(id?: ControlId): void { this.logic.release(id); }

  /** eső erőssége 0..1 (cseppek az üvegen, a törlő letisztítja) */
  setRain(v: number): void { this.uniforms.uRain.value = v; }
  /** a csomópont a kocsi keretében (teszt, súgó) */
  node(name: string): Object3D | null { return this.nodes.get(name)?.bone ?? null; }
  /** a mutató pillanatnyi kitérése 0..1 (teszt) */
  gauge(name: string): number { return this.gaugeVal.get(name) ?? 0; }
  lampLevelOf(id: LampId): number { const i = this.meta.lamps[id]; return i === undefined ? -1 : this.lampLevel[i]; }
  setVisible(v: boolean): void { this.root.visible = v; for (const m of this.mirrorMeshes) m.visible = this.mirrors; }
  dispose(): void { this.root.removeFromParent(); this.sh?.rt.dispose(); this.display?.texture.dispose(); this.root.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as MeshBasicMaterial).dispose(); } }); }
}
