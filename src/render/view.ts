// Megjelenítés: jelenet, fény, darabkezelő. ALAPVÁLTOZAT, gazdája a megjelenítés-munkás. A WorldView interfésze marad.
import { ACESFilmicToneMapping, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, Fog, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, Mesh, type Object3D, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import type { ChunkOutput, ChunkSpec } from '../core/types.ts';
import type { TrackNetwork } from '../core/track.ts';
import { listChunks } from '../world/context.ts';
import { getMaterial, signMaterial } from './materials.ts';
import { getModel } from './models.ts';

export interface ViewStats { fps: number; frameMs: number; calls: number; triangles: number; geometries: number; textures: number; chunksLoaded: number; chunksPending: number; heapMB: number }
interface Loaded { spec: ChunkSpec; group: Group; parts: { o: Object3D; from: number; to: number }[]; tex?: CanvasTexture; geos: BufferGeometry[] }
export interface ViewOptions { pixelRatio: number; chunkRadius: number; layers?: string[] }

export class WorldView {
  readonly renderer: WebGLRenderer; readonly scene = new Scene(); readonly camera = new PerspectiveCamera(60, 1, 0.05, 20000);
  /** minden világbeli tárgy ennek a gyereke, abszolút világkoordinátákkal; a lebegő origó ezt tolja el */
  readonly root = new Group();
  /** a kamera helye világkoordinátában (three tengelyek, double) */
  readonly eye = new Vector3();
  readonly errors: string[] = [];
  private origin = new Vector3(); private opt: ViewOptions; private specs: ChunkSpec[]; private loaded = new Map<string, Loaded>(); private pending = new Set<string>(); private workers: { w: Worker; busy: boolean }[] = []; private ready: Promise<unknown>;
  private sun = new DirectionalLight(0xfff2dd, 3.2); private last = performance.now(); private ema = 16;
  constructor(canvas: HTMLCanvasElement, net: TrackNetwork, base: string, opt: ViewOptions) {
    this.opt = opt; this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: false });
    const r = this.renderer; r.setPixelRatio(opt.pixelRatio); r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 0.9; r.outputColorSpace = SRGBColorSpace; r.info.autoReset = true;
    this.scene.background = new Color(0xa9c6e3); this.scene.fog = new Fog(0xb8cbdd, 800, 9000); this.scene.add(this.root, new HemisphereLight(0xcfe3ff, 0x6b6a55, 1.1), this.sun, this.sun.target);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); const c = this.sun.shadow.camera; c.left = c.bottom = -120; c.right = c.top = 120; c.near = 1; c.far = 800; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05;
    this.specs = listChunks(net);
    this.ready = Promise.all([0, 1].map(() => new Promise<void>((ok) => {
      const w = new Worker(new URL('../world/worker.ts', import.meta.url), { type: 'module' }), slot = { w, busy: false }; this.workers.push(slot);
      w.onerror = (e) => { this.errors.push(`worker: ${e.message}`); console.error('worker', e.message); };
      w.onmessage = (e) => { const m = e.data; if (m.type === 'ready') return ok(); if (m.type === 'chunk') { slot.busy = false; this.pending.delete(m.id); for (const x of m.errors) { this.errors.push(x); console.error('réteghiba', x); } this.addChunk(m.id, m.out); } };
      w.postMessage({ type: 'init', base });
    })));
    this.resize();
  }
  init(): Promise<unknown> { return this.ready; }
  resize(w = innerWidth, h = innerHeight): void { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  private dist(s: ChunkSpec): number { return s.kind === 'global' ? 0 : Math.max(0, Math.hypot(s.ox - this.eye.x, -s.oy - this.eye.z) - s.radius); }
  private addChunk(id: string, out: ChunkOutput): void {
    const spec = this.specs.find((s) => s.id === id)!, L: Loaded = { spec, group: new Group(), parts: [], geos: [] };
    L.group.position.set(spec.ox, spec.oh, -spec.oy);
    if (out.atlas) { L.tex = new CanvasTexture(out.atlas as unknown as HTMLCanvasElement); L.tex.colorSpace = SRGBColorSpace; L.tex.anisotropy = 8; L.tex.flipY = false; L.tex.repeat.y = -1; L.tex.offset.y = 1; }
    for (const p of out.meshes) {
      const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p.position, 3)); g.setAttribute('normal', new BufferAttribute(p.normal, 3)); g.setAttribute('uv', new BufferAttribute(p.uv, 2)); if (p.color) g.setAttribute('color', new BufferAttribute(p.color, 3, true)); g.setIndex(new BufferAttribute(p.index, 1));
      const m = new Mesh(g, p.material === 'sign' && L.tex ? signMaterial(L.tex) : getMaterial(p.material)); m.castShadow = p.cast; m.receiveShadow = true; L.geos.push(g); L.group.add(m); L.parts.push({ o: m, from: p.range[0], to: p.range[1] });
    }
    for (const p of out.instances) {
      const lods = getModel(p.model); if (!lods) continue; let from = p.range[0];
      for (const l of lods) { for (const q of l.parts) { const m = new InstancedMesh(q.geometry, q.material, p.matrix.length / 16); m.instanceMatrix = new InstancedBufferAttribute(p.matrix, 16); if (p.color) m.instanceColor = new InstancedBufferAttribute(p.color, 3); m.castShadow = !!q.cast; m.receiveShadow = true; m.computeBoundingSphere(); L.group.add(m); L.parts.push({ o: m, from, to: Math.min(l.to, p.range[1]) }); } from = l.to; }
    }
    L.group.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; }); this.root.add(L.group); this.loaded.set(id, L);
  }
  private stream(): void {
    for (const [id, L] of this.loaded) {
      const d = this.dist(L.spec);
      if (d > this.opt.chunkRadius * 1.25) { L.group.removeFromParent(); L.geos.forEach((g) => g.dispose()); L.tex?.dispose(); L.group.traverse((o) => { if (o instanceof InstancedMesh) o.dispose(); }); this.loaded.delete(id); continue; }
      for (const p of L.parts) p.o.visible = d >= p.from && d < p.to;
    }
    const want = this.specs.filter((s) => !this.loaded.has(s.id) && !this.pending.has(s.id) && this.dist(s) < this.opt.chunkRadius).sort((a, b) => this.dist(a) - this.dist(b));
    for (const s of this.workers) { if (s.busy) continue; const c = want.shift(); if (!c) break; s.busy = true; this.pending.add(c.id); s.w.postMessage({ type: 'build', id: c.id, only: this.opt.layers }); }
    this.wanted = want.length;
  }
  private wanted = 1;
  /** minden közeli darab kész-e (képernyőképhez, méréshez) */
  get settled(): boolean { return this.wanted === 0 && this.pending.size === 0; }
  /** nap kezdetétől másodperc → napállás */
  setTime(t: number): void { const a = ((t / 3600 - 6) / 12) * Math.PI, el = Math.max(0.12, Math.sin(a)) * 0.95; this.sun.userData.dir = new Vector3(Math.cos(a) * 0.8, el, 0.55).normalize(); }
  /** A kamerát (camera) a világgyökér egy gyerekéhez kötve vagy az eye/quaternion alapján állítja a hívó; itt történik az origóváltás és a rajzolás. */
  render(): void {
    if (this.eye.distanceTo(this.origin) > 400) { this.origin.set(Math.round(this.eye.x), Math.round(this.eye.y), Math.round(this.eye.z)); this.root.position.copy(this.origin).negate(); }
    this.camera.position.copy(this.eye).sub(this.origin); const d = (this.sun.userData.dir as Vector3 | undefined) ?? new Vector3(0.5, 0.7, 0.5);
    this.sun.target.position.copy(this.camera.position); this.sun.position.copy(this.camera.position).addScaledVector(d, 400);
    this.stream(); this.renderer.render(this.scene, this.camera);
    const n = performance.now(); this.ema += (n - this.last - this.ema) * 0.05; this.last = n;
  }
  stats(): ViewStats { const i = this.renderer.info; return { fps: 1000 / this.ema, frameMs: this.ema, calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, chunksLoaded: this.loaded.size, chunksPending: this.pending.size + this.wanted, heapMB: ((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1048576 }; }
}
