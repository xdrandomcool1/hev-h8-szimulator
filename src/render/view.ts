// Megjelenítés: jelenet, ég, fény, árnyék, darabok, élsimított célfelület. Leírás és mért számok: docs/TELJESITMENY.md, docs/ANYAGOK.md.
import './chunks.ts';
import { CustomToneMapping, DepthTexture, FloatType, FogExp2, GLSL3, Group, LinearFilter, type Material, Mesh, type Object3D, OrthographicCamera, PCFShadowMap, PerspectiveCamera, Scene, ShaderMaterial, SRGBColorSpace, type Texture, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget } from 'three';
import { param, paramNum } from '../core/query.ts';
import type { TrackNetwork } from '../core/track.ts';
import { listChunks } from '../world/context.ts';
import { Batch, cull, type CullPass, drawStats, installInstancedMultiDraw } from './batch.ts';
import { Arena } from './arena.ts';
import { LampGlow } from './glow.ts';
import { LampSet, SunShadows } from './lights.ts';
import { materialKeys } from './materials.ts';
import { modelKeys } from './models.ts';
import { QUALITY, type Quality, type QualityName } from './quality.ts';
import { HEV } from './shared.ts';
import { fullscreen, SkySystem } from './sky.ts';
import { ChunkStreamer } from './streaming.ts';
import { texturesReady } from './textures.ts';
import { applyWeather, Rain, WEATHER, type WeatherKind } from './weather.ts';

export interface ViewStats { fps: number; frameMs: number; calls: number; triangles: number; geometries: number; textures: number; chunksLoaded: number; chunksPending: number; heapMB: number; /** közelítő GPU-memória, MB */ gpuMB: number; shadowTriangles: number; cullMs: number; uploadMs: number; cpuMs: number; gpuMs: number; draws: number; programs: number }
export interface ViewOptions { pixelRatio: number; chunkRadius: number; layers?: string[]; quality?: QualityName; synth?: number }

export class WorldView {
  readonly renderer: WebGLRenderer; readonly scene = new Scene(); readonly camera = new PerspectiveCamera(60, 1, 0.05, 30000);
  /** minden világbeli tárgy ennek a gyereke, abszolút világkoordinátákkal; a lebegő origó ezt tolja el */
  readonly root = new Group();
  /** a kamera helye világkoordinátában (three tengelyek, double) */
  readonly eye = new Vector3();
  readonly errors: string[] = []; readonly quality: Quality; readonly sky: SkySystem; readonly lamps: LampSet; readonly streamer: ChunkStreamer; readonly shadows: SunShadows;
  private origin = new Vector3(); private last = performance.now(); private ema = 16; private target: WebGLRenderTarget; private present: Mesh; private presentCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1); private batchGroup = new Group(); private passes: CullPass[]; private runs = new Uint32Array(Arena.MAX_RUNS); private glow: LampGlow; private warmed = false; private started = false; private ratio = 1; private bloom: Bloom | null;
  private t = { cull: 0, cpu: 0, gpu: 0, calls: 0, tris: 0, shadow: 0, draws: 0 }; readonly gpuTimer: GpuTimer;
  constructor(canvas: HTMLCanvasElement, net: TrackNetwork, base: string, opt: ViewOptions) {
    const q = (this.quality = { ...QUALITY[(param('q') || opt.quality || 'high') as QualityName] ?? QUALITY.high }); q.radius = Math.min(opt.chunkRadius, new URLSearchParams(location.search).has('radius') ? 1e9 : q.radius);
    q.samples = paramNum('samples', q.samples); q.lamps = paramNum('lamps', q.lamps); // mérési felülbírálás
    const r = (this.renderer = new WebGLRenderer({ canvas, antialias: false, depth: false, alpha: false, powerPreference: 'high-performance', reversedDepthBuffer: true }));
    r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.toneMapping = CustomToneMapping; r.outputColorSpace = SRGBColorSpace; r.info.autoReset = false; r.debug.checkShaderErrors = paramNum('gldebug', import.meta.env?.DEV ? 1 : 0) === 1;
    if (!installInstancedMultiDraw(r)) this.errors.push('WEBGL_multi_draw hiányzik'); if (!r.capabilities.reversedDepthBuffer) console.warn('nincs fordított mélységpuffer: távol z-harc lehet');
    this.ratio = Math.min(opt.pixelRatio, new URLSearchParams(location.search).has('dpr') ? 9 : q.dpr);
    // Saját, 4× MSAA célfelület lebegőpontos, fordított mélységgel (0,05 m … 30 km z-harc nélkül). A tónusleképezés a feloldás ELŐTT,
    // az anyagshaderben fut, ezért az ég előtti vékony élek is simák; ehhez kell az isXRRenderTarget jelzés (a three csak így képez le célfelületre).
    const t = (this.target = new WebGLRenderTarget(4, 4, { samples: q.samples, colorSpace: SRGBColorSpace, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, resolveDepthBuffer: false, resolveStencilBuffer: false, depthTexture: new DepthTexture(4, 4, FloatType) })) as WebGLRenderTarget & { isXRRenderTarget?: boolean }; t.isXRRenderTarget = true; t.texture.internalFormat = 'RGBA8'; // a képpontok már sRGB-kódoltak; az MSAA-puffer és a feloldás formátuma így egyezik
    this.bloom = q.bloom ? new Bloom(r) : null;
    this.present = new Mesh(fullscreen(), new ShaderMaterial({ glslVersion: GLSL3, uniforms: { tImage: { value: t.texture }, tBloom: { value: this.bloom?.texture ?? null }, uBloom: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false, fog: false, defines: q.bloom ? { BLOOM: '' } : {}, vertexShader: 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `layout(location = 0) out highp vec4 o; in vec2 vUv; uniform sampler2D tImage, tBloom; uniform float uBloom; void main() { vec3 c = texture(tImage, vUv).rgb;
#ifdef BLOOM
	if (uBloom > 0.0) { vec3 b = texture(tBloom, vUv).rgb * uBloom; c = 1.0 - (1.0 - c) * (1.0 - min(b, vec3(1.0))); }
#endif
	vec2 q = vUv - 0.5; c *= 1.0 - 0.14 * dot(q, q); o = vec4(c, 1.0); }` })); this.present.frustumCulled = false;
    this.scene.fog = new FogExp2(0xb8cbdd, 1e-5); this.root.name = 'világ'; this.batchGroup.name = 'darabok'; this.batchGroup.matrixAutoUpdate = false; this.scene.add(this.root, this.batchGroup);
    this.sky = new SkySystem(r, this.scene, q.clouds); this.lamps = new LampSet(this.scene, q); this.shadows = new SunShadows(this.scene, q); this.passes = [{ planes: new Float64Array(24), n: 6 }, ...this.shadows.pass]; this.glow = new LampGlow(this.scene); this.rain = new Rain(this.scene);
    this.streamer = new ChunkStreamer(r, this.batchGroup, this.lamps, listChunks(net), base, { radius: q.radius, layers: opt.layers, synth: opt.synth ?? paramNum('synth', 0), budget: 2 }, this.errors);
    this.streamer.compile = (b) => this.compile(b); this.gpuTimer = new GpuTimer(r.getContext() as WebGL2RenderingContext); this.date(param('date')); this.resize();
  }
  private date(s: string): void { const d = s === 'today' ? new Date().toISOString().slice(0, 10) : s, m = /^(\d{4})-(\d\d?)-(\d\d?)$/.exec(d); if (m) this.sky.date = { y: +m[1], m: +m[2], d: +m[3] }; }
  private compile(o: Object3D): Promise<unknown> { if (!this.started) return Promise.resolve(); const r = this.renderer, old = r.getRenderTarget(); r.setRenderTarget(this.target); const p = r.compileAsync(o, this.camera, this.scene); r.setRenderTarget(old); return p; }
  /** Betöltés: workerek, textúrák, ég; minden bejegyzett anyag és modell shadere előre lefordul, így menet közben nincs fordítási akadás. */
  async init(): Promise<void> {
    const S = this.streamer; if (this.quality.radius && (S.opt.synth ?? 0) > 0) (await import('./synthKit.ts')).registerSynth();
    const batches: Batch[] = []; for (const k of materialKeys()) { batches.push(S.batchFor(k, true), S.batchFor(k, false)); } for (const k of modelKeys()) for (const l of S.modelFor(k)?.lods ?? []) batches.push(...l.parts);
    await Promise.all([S.ready, texturesReady(), this.imagesReady(batches)]);
    if (!this.sky.lightIntensity) this.sky.setTime(14 * 3600); for (let i = 0; i < 400 && !this.sky.ready; i++) { this.sky.update(this.eye); await new Promise((ok) => setTimeout(ok, 10)); }
    this.applySky(); this.started = true; for (const b of batches) b.visible = true; await this.compile(this.scene); await this.warm(batches); this.warmed = true;
  }
  /** a textúrák képe letöltődött-e (a közvetlen TextureLoader-használóké is), és a GPU-ra kerültek */
  private async imagesReady(bs: Batch[]): Promise<void> {
    const ts = new Set<Texture>(); for (const b of bs) for (const v of Object.values(b.material)) if ((v as Texture | null)?.isTexture) ts.add(v as Texture);
    for (let i = 0; i < 600; i++) { if ([...ts].every((t) => { const im = t.image as { complete?: boolean; width?: number } | null; return im && im.complete !== false && !!im.width; })) break; await new Promise((ok) => setTimeout(ok, 50)); }
    for (const t of ts) if (t.image && !(t as Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture) this.renderer.initTexture(t);
  }
  /** Minden anyag egyszer ténylegesen rajzol (elfajult háromszöget), hogy a GPU-csővezeték is létrejöjjön; az első valódi megjelenés így nem akad. */
  private async warm(bs: Batch[]): Promise<void> {
    this.shadows.setSun(this.sky.lightDir, this.sky.lightColor, Math.max(0.01, this.sky.lightIntensity)); this.shadows.invalidate(); this.frame(true, bs); this.frame(true, bs); (this.renderer.getContext() as WebGL2RenderingContext).finish(); await new Promise((ok) => setTimeout(ok, 0));
  }
  /** Automatikus felbontás: ha tartósan nem tartja a 60 képkockát, csökkenti a képpontarányt; ha bőven belefér, óvatosan emeli. */
  adaptive = false; private slow = 0; private quick = 0; private maxRatio = 0; private badRatio = 9; private badAt = 0;
  private adapt(dt: number, now: number): void {
    if (!this.adaptive || dt <= 0 || document.hidden) return; this.maxRatio ||= this.ratio; if (now - this.badAt > 90000) this.badRatio = 9;
    if (this.ema > 20.5) { this.slow += dt; this.quick = 0; } else if (this.ema < 17.6) { this.quick += dt; this.slow = 0; } else this.slow = this.quick = 0;
    if (this.slow > 2.5 && this.ratio > 0.75) { this.badRatio = this.ratio; this.badAt = now; this.ratio = Math.max(0.75, this.ratio * 0.86); this.slow = 0; this.resize(); }
    else if (this.quick > 9 && this.ratio < this.maxRatio - 0.01) { const r = Math.min(this.maxRatio, this.ratio * 1.09); this.quick = 0; if (r < this.badRatio - 0.02) { this.ratio = r; this.resize(); } }
  }
  resize(w = innerWidth, h = innerHeight): void { const r = this.renderer; r.setPixelRatio(this.ratio); r.setSize(w, h, false); const W = Math.floor(w * this.ratio), H = Math.floor(h * this.ratio); this.target.setSize(W, H); this.bloom?.setSize(W, H); HEV.hevRes.value.set(W, H); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  /** minden közeli darab kész-e (képernyőképhez, méréshez) */
  get settled(): boolean { return this.warmed && this.streamer.settled && this.sky.ready; }
  /** az indulási hely `radius` méteres köre kész-e (a játék betöltőképernyőjéhez elég) */
  ready(radius = 700): boolean { return this.warmed && this.sky.ready && this.streamer.nearReady(this.eye, radius); }
  /** időjárás; rainNear: ennél közelebb nem esik (fülke, utastér) */
  weather: WeatherKind = 'clear'; rainNear = 2.6; private rain!: Rain; private prevEye = new Vector3(); private vel = new Vector3();
  setWeather(k: WeatherKind): void { this.weather = k; applyWeather(this.sky, k); }
  /** nap kezdetétől másodperc (budapesti idő) → napállás a sky.date napján */
  setTime(t: number): void { this.sky.setTime(t); }
  private applySky(): void { const s = this.sky; this.renderer.toneMappingExposure = s.exposure; this.shadows.setSun(s.lightDir, s.lightColor, s.lightIntensity); }
  /** A kamerát (camera) a világgyökér egy gyerekéhez kötve vagy az eye/quaternion alapján állítja a hívó; itt történik az origóváltás és a rajzolás. */
  render(): void {
    const t0 = performance.now(), dt = Math.min(0.1, (t0 - this.last) / 1000); this.ema += (t0 - this.last - this.ema) * 0.05; this.last = t0; if (!this.warmed) return; this.adapt(dt, t0);
    if (this.eye.distanceTo(this.origin) > 400) { this.origin.set(Math.round(this.eye.x), Math.round(this.eye.y), Math.round(this.eye.z)); this.root.position.copy(this.origin).negate(); HEV.hevOrigin.value.set(this.origin.x % 4096, this.origin.y, this.origin.z % 4096); this.streamer.setOrigin(this.origin); this.shadows.invalidate(); }
    this.camera.position.copy(this.eye).sub(this.origin); this.camera.updateMatrixWorld(); HEV.hevTime.value += dt;
    this.sky.update(this.eye); this.applySky(); this.streamer.update(this.eye, this.camera, dt); if (this.streamer.changed) { this.streamer.changed = false; this.shadows.invalidate(); }
    this.lamps.update(this.eye, this.origin, this.sky.night, dt); this.glow.update(this.lamps, this.eye, this.origin, this.sky.night); if (dt > 0) this.vel.lerp(this.prevEye.subVectors(this.eye, this.prevEye).divideScalar(dt), Math.min(1, dt * 6)); this.prevEye.copy(this.eye); this.rain.update(WEATHER[this.weather].rain, this.eye, this.rainNear, this.vel); this.gpuTimer.begin(); this.frame(false); this.gpuTimer.end(); this.t.gpu = this.gpuTimer.ms; this.t.cpu = performance.now() - t0;
  }
  private frame(warm: boolean, bs: Batch[] = []): void {
    const r = this.renderer, S = this.streamer, t0 = performance.now(); this.shadows.update(this.eye, this.origin, this.camera, true); this.viewPlanes();
    const n = cull(S.draws(), S.batches, this.passes, this.eye.x, this.eye.y, this.eye.z, this.runs); if (warm) for (const b of bs) { for (let p = 0; p < 4; p++) if (b.instanced) b.pushInst(p, 0, 1); else b.push(p, 0, 3); b.visible = true; b.ready = true; }
    S.arena.putRuns(this.runs, n); S.arena.flushOffsets(); this.t.cull = performance.now() - t0;
    r.info.reset(); drawStats.triangles = drawStats.shadowTriangles = drawStats.draws = 0; r.setRenderTarget(this.target); r.render(this.scene, this.camera); const st = this.sky.night > 0.05 && this.bloom ? 0.55 * this.sky.night : 0; const pm = (this.present.material as ShaderMaterial).uniforms; pm.uBloom.value = st; if (st) this.bloom!.render(this.target.texture);
    this.t.calls = r.info.render.calls + 1; this.t.tris = r.info.render.triangles; this.t.shadow = drawStats.shadowTriangles; this.t.draws = drawStats.draws; r.setRenderTarget(null); r.render(this.present, this.presentCam);
  }
  private viewPlanes(): void {
    const c = this.camera, e = c.matrixWorld.elements, th = Math.tan((c.fov * Math.PI) / 360) / c.zoom, tw = th * c.aspect, P = this.passes[0].planes, E = this.eye, ax = (i: number) => [e[i * 4], e[i * 4 + 1], e[i * 4 + 2]], X = ax(0), Y = ax(1), Z = ax(2), set = (k: number, x: number, y: number, z: number, o: number) => { const l = Math.hypot(x, y, z); P[k * 4] = x / l; P[k * 4 + 1] = y / l; P[k * 4 + 2] = z / l; P[k * 4 + 3] = -(x * E.x + y * E.y + z * E.z) / l + o; };
    set(0, X[0] - Z[0] * tw, X[1] - Z[1] * tw, X[2] - Z[2] * tw, 0); set(1, -X[0] - Z[0] * tw, -X[1] - Z[1] * tw, -X[2] - Z[2] * tw, 0); set(2, Y[0] - Z[0] * th, Y[1] - Z[1] * th, Y[2] - Z[2] * th, 0); set(3, -Y[0] - Z[0] * th, -Y[1] - Z[1] * th, -Y[2] - Z[2] * th, 0); set(4, -Z[0], -Z[1], -Z[2], 0); set(5, Z[0], Z[1], Z[2], c.far);
  }
  stats(): ViewStats { const i = this.renderer.info, W = this.target.width * this.target.height, q = this.quality; return { fps: 1000 / this.ema, frameMs: this.ema, calls: this.t.calls, triangles: this.t.tris, shadowTriangles: this.t.shadow, geometries: i.memory.geometries, textures: i.memory.textures, chunksLoaded: this.streamer.loaded.size, chunksPending: this.streamer.waiting, heapMB: ((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1048576, gpuMB: (this.streamer.arena.gpuBytes + W * (q.samples * 8 + 8) + q.shadow.reduce((a, s) => a + s * s * 8, 0)) / 1048576 + this.textureMB(), cullMs: this.t.cull, uploadMs: this.streamer.uploadMs, cpuMs: this.t.cpu, gpuMs: this.t.gpu, draws: this.t.draws, programs: i.programs?.length ?? 0 }; }
  private texMB = 0; private texAt = 0;
  private textureMB(): number { const n = performance.now(); if (n - this.texAt < 2000) return this.texMB; this.texAt = n; const s = new Set<Texture>(); let b = 0; this.scene.traverse((o) => { const m = (o as Mesh).material as Material | Material[] | undefined; if (m) for (const x of Array.isArray(m) ? m : [m]) for (const v of Object.values(x)) if ((v as Texture | null)?.isTexture) s.add(v as Texture); }); for (const t of s) { const im = t.image as { width?: number; height?: number } | null; b += t.name.startsWith('felirat:') ? 2048 * 2048 * 5.33 : (im?.width ?? 0) * (im?.height ?? 0) * 5.33; } return (this.texMB = b / 1048576); }
}

/** GPU-idő EXT_disjoint_timer_query_webgl2-vel; ha nincs, -1. */
export class GpuTimer {
  ms = -1; readonly available: boolean; private gl: WebGL2RenderingContext; private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null; private q: WebGLQuery[] = []; private open: WebGLQuery | null = null; samples: number[] = []; record = false; private skipped = 0;
  constructor(gl: WebGL2RenderingContext) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as GpuTimer['ext']; this.available = !!this.ext; }
  begin(): void { const gl = this.gl, e = this.ext; if (!e) return; while (this.q.length && gl.getQueryParameter(this.q[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this.q.shift()!, v = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(e.GPU_DISJOINT_EXT)) { this.ms = this.ms < 0 ? v : this.ms + (v - this.ms) * 0.1; if (this.record) this.samples.push(v); } gl.deleteQuery(q); } if (this.q.length > 6) { this.skipped++; return; } this.open = gl.createQuery(); gl.beginQuery(e.TIME_ELAPSED_EXT, this.open!); }
  end(): void { if (!this.open || !this.ext) return; this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.q.push(this.open); this.open = null; }
}

/** Éjszakai ragyogás: negyed felbontású, két lépcsős elmosás a világos részekről. Nappal nem fut. */
class Bloom {
  private a: WebGLRenderTarget[]; private r: WebGLRenderer; private m: Mesh; private c = new OrthographicCamera(-1, 1, 1, -1, 0, 1); private u = { t: { value: null as Texture | null }, d: { value: new Vector4() } };
  constructor(r: WebGLRenderer) { this.r = r; this.a = [0, 1, 2, 3].map(() => { const t = new WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false }); return t; }); this.m = new Mesh(fullscreen(), new ShaderMaterial({ glslVersion: GLSL3, uniforms: this.u, depthTest: false, depthWrite: false, toneMapped: false, fog: false, vertexShader: 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `layout(location = 0) out highp vec4 o; in vec2 vUv; uniform sampler2D t; uniform vec4 d; void main() { vec3 c = vec3(0.0); if (d.z > 0.5) { for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec3 s = texture(t, vUv + (vec2(x, y) * 2.0 - 1.0) * d.xy).rgb; float l = max(s.r, max(s.g, s.b)); c += s * smoothstep(0.72, 1.0, l) * 0.25; } } else { c = texture(t, vUv).rgb * 0.227; c += (texture(t, vUv + d.xy * 1.385).rgb + texture(t, vUv - d.xy * 1.385).rgb) * 0.316; c += (texture(t, vUv + d.xy * 3.23).rgb + texture(t, vUv - d.xy * 3.23).rgb) * 0.0703; } o = vec4(c, 1.0); }` })); this.m.frustumCulled = false; }
  get texture(): Texture { return this.a[3].texture; }
  setSize(w: number, h: number): void { this.a.forEach((t, i) => t.setSize(Math.max(4, w >> (i < 2 ? 2 : 4)), Math.max(4, h >> (i < 2 ? 2 : 4)))); }
  render(src: Texture): void { const p = (t: Texture, o: WebGLRenderTarget, x: number, y: number, b: number) => { this.u.t.value = t; this.u.d.value.set(x, y, b, 0); this.r.setRenderTarget(o); this.r.render(this.m, this.c); }, [a, b, c, d] = this.a; p(src, a, 0.5 / a.width, 0.5 / a.height, 1); p(a.texture, b, 1 / a.width, 0, 0); p(b.texture, c, 0, 1 / a.height, 0); p(c.texture, b, 1 / c.width, 0, 0); p(b.texture, d, 0, 1 / c.height, 0); }
}
