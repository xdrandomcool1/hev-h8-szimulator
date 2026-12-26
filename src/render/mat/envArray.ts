// A környezet textúratömbjei és a rájuk épülő két shader (berendezés: env*, talaj: env_ground). Gazdája a terep-munkás.
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, UnsignedByteType, type WebGLProgramParametersWithUniforms } from 'three';
import { HEV } from '../shared.ts';

const cache = new Map<string, DataArrayTexture>();
/** rácsba rendezett rétegek (cols × rows, egyenként size px) betöltése textúratömbbe */
export function arrayTex(path: string, size: number, cols: number, rows: number, srgb: boolean): DataArrayTexture {
  const had = cache.get(path); if (had) return had;
  const n = cols * rows, d = new Uint8Array(size * size * 4 * n).fill(128), t = new DataArrayTexture(d, size, size, n);
  t.format = RGBAFormat; t.type = UnsignedByteType; t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace; t.name = path; cache.set(path, t);
  fetch(new URL('tex/' + path, document.baseURI).href).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((bmp) => {
    const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true })!; c.drawImage(bmp, 0, 0);
    // a kép felülről lefelé, a textúra v-je alulról felfelé nő
    for (let i = 0; i < n; i++) { const s = c.getImageData((i % cols) * size, Math.floor(i / cols) * size, size, size).data, o = i * size * size * 4; for (let y = 0; y < size; y++) d.set(s.subarray(y * size * 4, (y + 1) * size * 4), o + (size - 1 - y) * size * 4); }
    t.needsUpdate = true; bmp.close();
  }).catch((e) => console.error('textúratömb:', path, e));
  t.needsUpdate = true; return t;
}

const FRAME = /* glsl */ `
mat3 envFrame(vec3 eye, vec3 N, vec2 dx, vec2 dy) {
	vec3 q0 = dFdx(eye), q1 = dFdy(eye), q1p = cross(q1, N), q0p = cross(N, q0);
	vec3 T = q1p * dx.x + q0p * dy.x, B = q1p * dx.y + q0p * dy.y;
	float d = max(dot(T, T), dot(B, B)), s = d == 0.0 ? 0.0 : inversesqrt(d);
	return mat3(T * s, B * s, N);
}`;
type Shader = WebGLProgramParametersWithUniforms;
const biasV = (b: number) => (b ? `\n	mvPosition.xyz *= 1.0 - ${(b * 0.0006).toFixed(6)}; gl_Position = projectionMatrix * mvPosition;` : '');

/** Úthoz, épülethez, berendezéshez: a réteget az UV egész része választja ki (src/world/layers/env/tex.ts). bias: útnál 1, burkolati jelnél 2 */
export function envMaterial(o: { bias?: number; macro?: number; normal?: number } = {}): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, vertexColors: true }), b = o.bias ?? 0, mac = o.macro ?? 0.12, ns = o.normal ?? 1;
  m.customProgramCacheKey = () => `env|${b}|${mac}|${ns}`;
  m.onBeforeCompile = (sh: Shader) => {
    Object.assign(sh.uniforms, { envA: { value: arrayTex('buildings/env_a.webp', 256, 8, 8, true) }, envN: { value: arrayTex('buildings/env_n.webp', 256, 8, 8, false) }, hevNoise: HEV.hevNoise, hevNight: HEV.hevNight });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying highp vec2 vEnvUv; varying vec3 vEnvP;').replace('#include <uv_vertex>', '#include <uv_vertex>\n	vEnvUv = uv; vEnvP = position;').replace('#include <project_vertex>', `#include <project_vertex>${biasV(b)}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray envA, envN; uniform sampler2D hevNoise; uniform float hevNight; varying highp vec2 vEnvUv; varying vec3 vEnvP;
vec4 envNR; vec2 envDx, envDy; float envGlass;${FRAME}`)
      .replace('#include <map_fragment>', `
	vec2 envL = floor(vEnvUv / 256.0); vec3 envQ = vec3(vEnvUv - envL * 256.0, envL.x + envL.y * 8.0);
	envDx = dFdx(vEnvUv); envDy = dFdy(vEnvUv);
	envNR = textureGrad(envN, envQ, envDx, envDy); envGlass = 1.0 - smoothstep(0.1, 0.24, envNR.b);
	diffuseColor *= textureGrad(envA, envQ, envDx, envDy);
	diffuseColor.rgb *= 1.0 + ${mac.toFixed(3)} * (texture2D(hevNoise, (vEnvP.xz + vEnvP.y * 0.37) * 0.02).r - 0.5) * 2.0;`)
      .replace('#include <color_fragment>', `
	#ifdef USE_COLOR
		diffuseColor.rgb *= mix(vColor.rgb, vec3(1.0), envGlass * step(envQ.z, 27.0));
	#endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(envNR.b, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', `
	{ vec3 n = vec3(envNR.rg * 2.0 - 1.0, 0.0) * ${ns.toFixed(2)}; n.z = sqrt(max(0.05, 1.0 - dot(n.xy, n.xy))); normal = normalize(envFrame(-vViewPosition, normal, envDx, envDy) * n); }`)
      .replace('#include <emissivemap_fragment>', `
	if (hevNight > 0.02 && envGlass > 0.5 && envQ.z < 27.0) { // éjjel az ablakok egy része világít
		vec3 c = floor(vec3(floor(vEnvUv), 1.0) + floor(vEnvP / 3.0) * 7.0); float r = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
		totalEmissiveRadiance += hevNight * step(0.62, r) * mix(vec3(1.0, 0.62, 0.28), vec3(0.75, 0.85, 1.0), step(0.93, r)) * (0.35 + 0.65 * fract(r * 57.0)) * 0.55;
	}`);
  };
  return m;
}

/** Talaj: 6 réteg keverése. color.rgb = száraz gyep, szántó, erdőtalaj; uv = murva, burkolt; a maradék zöld gyep. */
export function groundMaterial(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.97, metalness: 0, vertexColors: true });
  m.customProgramCacheKey = () => 'env_ground';
  m.onBeforeCompile = (sh: Shader) => {
    Object.assign(sh.uniforms, { envA: { value: arrayTex('terrain/ground_a.webp', 512, 1, 6, true) }, envN: { value: arrayTex('terrain/ground_n.webp', 512, 1, 6, false) }, hevNoise: HEV.hevNoise });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vEnvW; varying highp vec3 vEnvP;').replace('#include <uv_vertex>', '#include <uv_vertex>\n	vEnvW = uv; vEnvP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray envA, envN; uniform sampler2D hevNoise; varying vec2 vEnvW; varying highp vec3 vEnvP; vec2 envNr;${FRAME}`)
      .replace('#include <map_fragment>', `
	vec2 P = vec2(vEnvP.x, -vEnvP.z), uv1 = P * 0.25, uv2 = vec2(P.y - P.x * 0.5, P.x + P.y * 0.5) * 0.056, dx1 = dFdx(uv1), dy1 = dFdy(uv1), dx2 = dFdx(uv2), dy2 = dFdy(uv2);
	vec4 n1 = texture2D(hevNoise, P * 0.004), n2 = texture2D(hevNoise, P * 0.036);
	float w[6]; w[1] = vColor.r; w[2] = vColor.g; w[3] = vColor.b; w[4] = vEnvW.x; w[5] = vEnvW.y; w[0] = max(0.0, 1.0 - w[1] - w[2] - w[3] - w[4] - w[5]);
	{ float k = w[0] * smoothstep(0.42, 0.78, n1.r * 0.6 + n2.g * 0.4) * 0.22; w[0] -= k; w[1] += k; } // foltokban kiégett gyep
	{ float k = w[1] * 0.66; w[1] -= k; w[0] += k; } // május: a gyep nagy része zöld (B, a megállófotók)
	vec3 c = vec3(0.0); envNr = vec2(0.0); float s = 0.0, far = smoothstep(18.0, 120.0, length(vViewPosition));
	for (int i = 0; i < 6; i++) {
		if (w[i] < 0.02) continue;
		vec3 a = mix(textureGrad(envA, vec3(uv1, float(i)), dx1, dy1).rgb, textureGrad(envA, vec3(uv2, float(i)), dx2, dy2).rgb, 0.3 + 0.55 * far);
		if (i == 0) a *= vec3(0.80, 1.10, 0.62);
		float q = w[i] * w[i] * (0.35 + dot(a, vec3(0.9)) + (n2.a - 0.5) * 0.2 + n2.r * 0.4);
		c += a * q; s += q; if (far < 0.95) envNr += (textureGrad(envN, vec3(uv1, float(i)), dx1, dy1).rg * 2.0 - 1.0) * q;
	}
	c /= s; envNr *= (1.0 - far) / s;
	diffuseColor.rgb = c * (0.82 + 0.36 * n2.r) * (0.86 + 0.28 * n1.g) * mix(vec3(1.0), vec3(1.05, 1.0, 0.9), n1.b);`)
      .replace('#include <color_fragment>', '')
      .replace('#include <normal_fragment_maps>', '{ vec3 n = vec3(envNr, 1.0); normal = normalize(envFrame(-vViewPosition, normal, dx1, dy1) * n); }');
  };
  return m;
}
