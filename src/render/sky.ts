// Égbolt: a légkörszámítás (skyWorker) eredménye textúrában, rajta felhőrétegek, napkorong, csillagok, városi derengés.
// Ugyanebből készül a környezeti fény (PMREM) és a pára színe, ezért a három mindig összeillik.
import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, DataUtils, EquirectangularReflectionMapping, GLSL3, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PMREMGenerator, RepeatWrapping, RGBAFormat, type Scene, ShaderMaterial, Vector3, Vector4, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { budapestEpoch, computeSky, dirOf, SKY_H, SKY_W, sunPosition, type SkyResult } from './atmosphere.ts';
import { ATM } from './chunks.ts';
import { HEV } from './shared.ts';

const SKY_GLSL = /* glsl */ `
uniform sampler2D tLut, hevNoise; uniform vec3 uSun, uSunE, uSkyE; uniform float uGain, uNight, hevTime; uniform vec4 uCloud; uniform vec3 hevOrigin; uniform vec3 uEye;
const float PI_ = 3.14159265;
vec3 skyBase(vec3 d) {
	float el = asin(clamp(d.y, -1.0, 1.0)) / (PI_ * 0.5), v = 0.5 + 0.5 * sign(el) * sqrt(abs(el));
	float c = dot(normalize(d.xz + 1e-6), normalize(uSun.xz + 1e-6)), u = acos(clamp(c, -1.0, 1.0)) / PI_;
	return texture(tLut, vec2((u * ${(SKY_W - 1).toFixed(1)} + 0.5) / ${SKY_W.toFixed(1)}, v)).rgb;
}
float cum(vec2 p) { // gomolyfelhő sűrűsége: nagy foltok, rajtuk egyre finomabb széldarabolás
	float a = texture(hevNoise, p * 0.021).b * 0.62 + texture(hevNoise, p * 0.083 + 0.31).r * 0.46, e = texture(hevNoise, p.yx * 0.37 + 0.17).g;
	return a - (e - 0.4) * 0.16;
}
vec3 skyColor(vec3 d, bool disc) {
	vec3 sky = skyBase(d), col = sky; float mu = dot(d, uSun), up = max(d.y, 0.0);
	float ang = acos(clamp(mu, -1.0, 1.0));
	vec3 sunL = uSunE;
	col += sunL * (0.030 * exp(-ang * 26.0) + 0.006 * exp(-ang * 7.0)) * smoothstep(-0.03, 0.02, d.y);
	if (disc) col += sunL * 90.0 * smoothstep(0.00505, 0.00445, ang) * step(0.0, d.y);
	#ifdef HEV_CLOUDS
	if (d.y > 0.004) {
		vec2 org = uEye.xz * 0.001;
		// fátyolfelhő 8 km-en
		{ float t = 8.0 / (d.y + 0.06); vec2 p = d.xz * t + org; float n = texture(hevNoise, vec2(p.x * 0.010 + p.y * 0.004, p.y * 0.034)).r * 0.6 + texture(hevNoise, p.yx * vec2(0.05, 0.02) + 0.2).g * 0.4;
			float c = smoothstep(0.52, 1.0, n) * uCloud.y * exp(-t * 0.022); col = mix(col, uSunE * (0.10 + 0.30 * pow(max(mu, 0.0), 8.0)) + uSkyE * 0.30, c * 0.55); }
		// gomolyok 1,4 km-en
		float t = 1.4 / (d.y + 0.035); vec2 p = d.xz * t + org + vec2(hevTime * 0.004, hevTime * 0.0016);
		float n = cum(p), cov = uCloud.x, a = smoothstep(cov, cov + 0.16, n) * exp(-t * 0.05);
		if (a > 0.002) {
			vec2 q = normalize(uSun.xz + 1e-5) * 0.22 * clamp(length(uSun.xz) / max(uSun.y, 0.18), 0.0, 2.4);
			float dens = clamp((n - cov) * 4.2, 0.0, 1.0), sh = clamp((cum(p + q) - cov) * 3.4, 0.0, 1.0);
			float lit = exp(-dens * 0.9 - sh * 1.35), silver = pow(max(mu, 0.0), 10.0) * (1.0 - dens) * 1.1;
			vec3 c = uSunE * (0.05 + 0.235 * lit + 0.30 * silver) + uSkyE * mix(0.40, 0.24, dens);
			col = mix(col, mix(sky, c, exp(-t * 0.055)), a);
		}
	}
	#endif
	// zárt felhőzet: az egész ég egyenletes szürke, a nap körül kicsit világosabb
	if (uCloud.z > 0.0) { float gr = 0.62 + 0.38 * up; vec3 ov = (uSkyE * 0.34 + uSunE * 0.055) * gr * (1.0 + 0.35 * pow(max(mu, 0.0), 3.0)); ov = mix(vec3(dot(ov, vec3(0.2126, 0.7152, 0.0722))), ov, 0.35) * (0.9 + 0.2 * texture(hevNoise, d.xz / (max(d.y, 0.0) + 0.25) * 0.09 + hevTime * 0.0006).r); col = mix(col, ov, min(1.0, uCloud.z * 2.0) * smoothstep(-0.02, 0.03, d.y)); }
	col *= uGain;
	// éjszaka: a lakott terület derengése a horizonton, nyugat (Budapest) felé erősebb; csillagok
	vec3 glow = vec3(0.034, 0.027, 0.022) * exp(-up * 7.0) * (0.45 + 0.55 * smoothstep(-0.2, 1.0, -d.x)) + vec3(0.0035, 0.0048, 0.0085);
	col += glow * uNight;
	if (disc && uNight > 0.3 && d.y > 0.05) { vec3 g = d * 190.0, c = floor(g), f = fract(g) - 0.5; float h = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453); if (h > 0.9965) col += vec3(0.9, 0.95, 1.0) * smoothstep(0.32, 0.0, length(f)) * (h - 0.9965) * 60.0 * uNight * smoothstep(0.05, 0.4, d.y); }
	return col;
}`;
const VERT = /* glsl */ `out vec3 vRay; out vec2 vUv2; void main() { vUv2 = position.xy * 0.5 + 0.5; vRay = vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.0) * mat3(viewMatrix);
	#ifdef USE_REVERSED_DEPTH_BUFFER
		gl_Position = vec4(position.xy, 0.0, 1.0);
	#else
		gl_Position = vec4(position.xy, 1.0, 1.0);
	#endif
}`;
export const fullscreen = (): BufferGeometry => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; };
const lum = (c: ArrayLike<number>): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const smooth = (a: number, b: number, v: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface SkyDate { y: number; m: number; d: number }
export class SkySystem {
  readonly sunDir = new Vector3(0.4, 0.8, 0.4); /** az árnyékot vető fény: nappal a Nap, éjjel a Hold */ readonly lightDir = new Vector3(0.4, 0.8, 0.4); readonly lightColor = new Color(1, 1, 1); lightIntensity = 0; exposure = 1; night = 0; elevation = 1;
  readonly mesh: Mesh; date: SkyDate = { y: 2026, m: 5, d: 20 }; haze = 4; /** a közvetlen napfény aránya (felhőzet) */ sunCut = 1; /** szórt fény szorzója felhős időben */ envMul = 1; /** a pára sűrűsége a derült időhöz képest */ fogMul = 1; envMs = 0; lutMs = 0; private lastSun = 99; private envSun = 99; private busy = false; private want: { sun: number; haze: number } | null = null; private has = false;
  private lut: DataTexture; private w: Worker | null = null; private r: WebGLRenderer; private scene: Scene; private env: ReturnType<PMREMGenerator["fromEquirectangular"]> | null = null; private eq: WebGLRenderTarget; private pm: PMREMGenerator; private eqMesh: Mesh; private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1); private envDirty = false; private res: SkyResult | null = null; private eqScene: Mesh;
  private u = { tLut: { value: null as DataTexture | null }, uSun: { value: new Vector3() }, uSunE: { value: new Vector3() }, uSkyE: { value: new Vector3() }, uGain: { value: 1 }, uNight: { value: 0 }, uCloud: { value: new Vector4(0.62, 0.8, 0, 0) }, uEye: { value: new Vector3() }, uGround: { value: new Vector3() } };
  constructor(r: WebGLRenderer, scene: Scene, clouds: boolean) {
    this.r = r; this.scene = scene; this.pm = new PMREMGenerator(r);
    this.lut = new DataTexture(new Uint16Array(SKY_W * SKY_H * 4), SKY_W, SKY_H, RGBAFormat, HalfFloatType); this.lut.magFilter = this.lut.minFilter = LinearFilter; this.lut.wrapS = this.lut.wrapT = ClampToEdgeWrapping; this.u.tLut.value = this.lut;
    const uniforms = { ...this.u, hevNoise: HEV.hevNoise, hevTime: HEV.hevTime, hevOrigin: HEV.hevOrigin }, defines = clouds ? { HEV_CLOUDS: '' } : {};
    this.mesh = new Mesh(fullscreen(), new ShaderMaterial({ glslVersion: GLSL3, uniforms, defines: { ...defines }, depthWrite: false, fog: false, vertexShader: VERT, fragmentShader: /* glsl */ `layout(location = 0) out highp vec4 outColor; in vec3 vRay;${SKY_GLSL}
#define gl_FragColor outColor
void main() { vec3 c = skyColor(normalize(vRay), true); gl_FragColor = vec4(c, 1.0);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.name = 'ég'; this.mesh.matrixAutoUpdate = false; scene.add(this.mesh);
    // félgömbtérkép a környezeti fényhez: napkorong nélkül, a horizont alatt a talaj visszavert fénye
    this.eq = new WebGLRenderTarget(256, 128, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, depthBuffer: false, generateMipmaps: false }); this.eq.texture.mapping = EquirectangularReflectionMapping;
    this.eqMesh = new Mesh(fullscreen(), new ShaderMaterial({ glslVersion: GLSL3, uniforms, defines: { ...defines }, depthTest: false, depthWrite: false, fog: false, toneMapped: false, vertexShader: VERT, fragmentShader: /* glsl */ `layout(location = 0) out highp vec4 outColor; in vec2 vUv2; uniform vec3 uGround;${SKY_GLSL}
void main() { float a = (vUv2.x - 0.5) * 2.0 * PI_, b = (vUv2.y - 0.5) * PI_; vec3 d = vec3(cos(b) * cos(a), sin(b), cos(b) * sin(a)); vec3 s = skyColor(vec3(d.x, max(d.y, 0.002), d.z), false); outColor = vec4(mix(uGround, s, smoothstep(-0.06, 0.02, d.y)), 1.0); }` })); this.eqMesh.frustumCulled = false; this.eqScene = this.eqMesh;
    for (const m of [this.mesh, this.eqMesh]) (m.material as ShaderMaterial).uniforms.uGround = this.u.uGround;
  }
  /** cover: gomolyfelhő 0 (derült) … 1 (borult); cirrus 0..1 */
  setClouds(cover: number, cirrus: number): void { this.u.uCloud.value.set(0.86 - cover * 0.5, cirrus, Math.max(0, cover - 1), 0); this.envDirty = true; }
  /** seconds: helyi (budapesti) idő éjféltől */
  setTime(seconds: number): void {
    const p = sunPosition(budapestEpoch(this.date.y, this.date.m, this.date.d, seconds)); this.elevation = p.elevation; const d = dirOf(p.elevation, p.azimuth), D = 180 / Math.PI, el = p.elevation * D;
    this.sunDir.set(d[0], d[1], d[2]); this.u.uSun.value.copy(this.sunDir); this.night = smooth(1.5, -6, el);
    if (Math.abs(el - this.lastSun) > (Math.abs(el) < 12 ? 0.06 : 0.25)) { this.lastSun = el; this.request({ sun: p.elevation, haze: this.haze }); }
    // fényirány: 0,08°-os lépésekben, hogy az árnyék széle ne remegjen; −3° alatt a (valóshoz nem kötött) holdfény
    const src = el > -2.5 ? d : dirOf(0.72, p.azimuth + 2.3), q = 0.0014; this.lightDir.set(Math.round(src[0] / q) * q, Math.max(Math.round(src[1] / q) * q, 0.035), Math.round(src[2] / q) * q).normalize();
    if (this.res) this.apply();
  }
  private request(q: { sun: number; haze: number }): void {
    this.want = q; if (this.busy) return; this.busy = true;
    if (!this.w) { this.w = new Worker(new URL('./skyWorker.ts', import.meta.url), { type: 'module' }); this.w.onmessage = (e) => { this.busy = false; this.take(e.data.r); this.lutMs = e.data.ms; if (this.want) this.request(this.want); }; this.w.onerror = () => { this.busy = false; if (this.want) this.take(computeSky(this.want)); }; }
    this.w.postMessage(q); this.want = null;
  }
  private take(r: SkyResult): void { const o = this.lut.image.data as unknown as Uint16Array; for (let i = 0; i < r.lut.length; i++) o[i] = DataUtils.toHalfFloat(Math.min(6e4, r.lut[i])); this.lut.needsUpdate = true; this.res = r; this.has = true; this.apply(); if (Math.abs(this.lastSun - this.envSun) > (Math.abs(this.lastSun) < 12 ? 0.5 : 2.5)) this.envDirty = true; }
  private apply(): void {
    const r = this.res!, el = (this.elevation * 180) / Math.PI, dir = Math.max(0, Math.sin(this.elevation)), E = lum(r.sunE) * dir * 0.8 * (0.3 + 0.7 * this.sunCut) + lum(r.skyE) * 1.3;
    // expozíció: a szem/kamera alkalmazkodása; 3,4 fölött inkább a fényeket emeljük, hogy a világító felületek ne égjenek ki
    const want = (1.62 - 0.42 * (1 - this.sunCut)) * (3.4 / (E + 0.0009)) ** 0.62, cap = Math.min(want, 3.0), gain = Math.min(30, (want / cap) ** 0.85); this.exposure = cap; this.u.uGain.value = gain; this.u.uNight.value = this.night;
    this.u.uSunE.value.set(...r.sunE); this.u.uSkyE.value.set(...r.skyE);
    const s = el > -2.5 ? smooth(-1.2, 0.6, el) : 0, m = Math.max(...r.sunE, 1e-6); if (s > 0) { this.lightColor.setRGB(r.sunE[0] / m, r.sunE[1] / m, r.sunE[2] / m); this.lightIntensity = m * s * gain * this.sunCut; } else { this.lightColor.setRGB(0.62, 0.76, 1); this.lightIntensity = 0.05 * smooth(-3.5, -9, el); }
    const g = this.u.uGround.value; for (const [i, a] of [0.13, 0.13, 0.085].entries()) g.setComponent(i, (a / Math.PI) * (r.sunE[i] * dir * 0.8 + r.skyE[i]) * gain + 0.006 * this.night);
    // pára: 24 km körüli látótávolság 550 nm-en, a kék jobban szóródik; színe a horizonté
    const n = this.night; const fm = this.fogMul; ATM[0] = 1.18e-4 * fm; ATM[1] = 1.5e-4 * (1 + (fm - 1) * 0.8); ATM[2] = 2.05e-4 * (1 + (fm - 1) * 0.6); ATM[3] = 1; for (let k = 0; k < 4; k++) for (let q = 0; q < 3; q++) ATM[4 + k * 4 + q] = r.horizon[k][q] * gain * (k === 3 ? 0.8 : 1) + (k === 0 ? [0.024, 0.021, 0.02][q] * n : 0);
    // zárt felhőzetnél a pára színe az egyenletes szürke égé (ugyanaz a képlet, mint a shaderben), nem a derült horizonté
    const oc = Math.min(1, this.u.uCloud.value.z * 2); if (oc > 0) { const ov = [0, 1, 2].map((q) => (r.skyE[q] * 0.34 + r.sunE[q] * 0.055) * 0.62 * gain), g0 = lum(ov); for (let q = 0; q < 3; q++) { const c = g0 + (ov[q] - g0) * 0.35 + 0.02 * n; ATM[4 + q] += (c - ATM[4 + q]) * oc; for (let k = 1; k < 4; k++) ATM[4 + k * 4 + q] *= 1 - oc; } }
    const l = Math.hypot(this.sunDir.x, this.sunDir.z) || 1; ATM[20] = this.sunDir.x / l; ATM[22] = this.sunDir.z / l; ATM[23] = 1100; HEV.hevNight.value = this.night; HEV.hevSun.value.copy(this.sunDir);
  }
  get ready(): boolean { return this.has && !this.busy && !this.envDirty; }
  /** képkockánként; true, ha most készült új környezeti térkép */
  update(eye: Vector3): boolean {
    this.u.uEye.value.copy(eye); if (!this.envDirty || !this.has) return false; this.envDirty = false; this.envSun = this.lastSun; const t = performance.now(), r = this.r, old = r.getRenderTarget(), tm = r.toneMapping, sh = r.shadowMap.enabled; r.shadowMap.enabled = false;
    r.setRenderTarget(this.eq); r.render(this.eqScene, this.cam); this.env = this.pm.fromEquirectangular(this.eq.texture, this.env); this.scene.environment = this.env.texture; /* a felhők szórt fénye */ this.scene.environmentIntensity = 1.35 * this.envMul; r.setRenderTarget(old); r.toneMapping = tm; r.shadowMap.enabled = sh; this.envMs = performance.now() - t; return true;
  }
}

