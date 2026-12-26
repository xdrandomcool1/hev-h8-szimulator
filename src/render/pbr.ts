// Közös PBR-anyagsegédek: méteres UV, ismétlődést törő mintavétel, makróvariáció, éjszakai emisszió, lombanyag, vezetékanyag.
// Használat: docs/ANYAGOK.md. Minden itt készült anyag egy közös shaderváltozat-családot használ, ezért olcsó sokat csinálni belőlük.
import { Color, type ColorRepresentation, DoubleSide, FrontSide, type Material, MeshStandardMaterial, type Side, type Texture, Vector2, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { paramNum } from '../core/query.ts';
import { HEV } from './shared.ts';
import { tex } from './textures.ts';
import './chunks.ts';

type TexIn = string | Texture;
export interface TiledOptions {
  /** fájlnév a public/tex/ alatt, vagy kész Texture. map: sRGB albedó; normalMap: OpenGL (+Y fel); ormMap: R=AO, G=érdesség, B=fémesség */
  map?: TexIn; normalMap?: TexIn; ormMap?: TexIn; roughnessMap?: TexIn; emissiveMap?: TexIn; alphaMap?: TexIn;
  /** a textúra egy ismétlődése ennyi méter (szám vagy [u, v]); alap 1 */
  scale?: number | [number, number];
  /** 'none': rendezett mintához (tégla, térkő, cserép); 'stochastic': rendezetlenhez (fű, zúzottkő, föld, beton, aszfalt), eltünteti a csempézést */
  antiTile?: 'none' | 'stochastic';
  /** nagy léptékű foltosság: size méter, amount 0..1 (0,15–0,35 a jó), hue 0..1 színeltolás a meleg/hideg felé, rough érdességingadozás */
  macro?: { size: number; amount: number; hue?: number; rough?: number } | false;
  color?: ColorRepresentation; roughness?: number; metalness?: number; normalScale?: number; aoIntensity?: number; envMapIntensity?: number;
  emissive?: ColorRepresentation; emissiveIntensity?: number; /** az emisszió csak sötétben ég */ night?: boolean;
  side?: Side; transparent?: boolean; opacity?: number; alphaTest?: number; depthWrite?: boolean; vertexColors?: boolean; flatShading?: boolean;
  /** rajzolási elsőbbség egymásra fektetett lapoknál (út a terepen: 1, útburkolati jel az úton: 2); 1–4 */
  layerBias?: number;
  /** szél: a csúcsok kilengése méterben a modell origójától mért magassággal arányosan */
  wind?: number;
  /** lomb: a hátulról jövő napfény átüt */
  translucency?: number;
}
const T = (t: TexIn | undefined, srgb = false): Texture | null => (t === undefined ? null : typeof t === 'string' ? tex(t, { srgb }) : t);

const VERT_PARS = /* glsl */ `
uniform vec2 hevTile; uniform float hevTime; varying vec2 vHevUv;`;
const FRAG_PARS = /* glsl */ `
uniform sampler2D hevNoise; uniform vec4 hevMacro; uniform float hevMacroRough; uniform float hevNight; varying vec2 vHevUv;
#ifdef HEV_STOCHASTIC
uniform float hevStochFar;
vec4 hevS; float hevSf; vec2 hevDx, hevDy;
bool hevStochNear() { return hevStochFar <= 0.0 || length(vViewPosition) < hevStochFar; }
void hevPrep(vec2 uv) {
	if (!hevStochNear()) return;
	hevDx = dFdx(uv); hevDy = dFdy(uv);
	float k = textureLod(hevNoise, uv * 0.043, 0.0).r * 9.0, i = floor(k), f = fract(k);
	hevS = vec4(sin(vec2(3.0, 7.0) * i), sin(vec2(3.0, 7.0) * (i + 1.0))); hevSf = f;
}
vec4 hevTex(sampler2D s, vec2 uv) {
	if (!hevStochNear()) return texture2D(s, uv);
	vec4 a = textureGrad(s, uv + hevS.xy, hevDx, hevDy), b = textureGrad(s, uv + hevS.zw, hevDx, hevDy);
	return mix(a, b, smoothstep(0.25, 0.75, hevSf - 0.12 * dot(a.rgb - b.rgb, vec3(1.0))));
}
#else
void hevPrep(vec2 uv) {}
vec4 hevTex(sampler2D s, vec2 uv) { return texture2D(s, uv); }
#endif
`;

function patch(m: MeshStandardMaterial, o: TiledOptions): void {
  const s = Array.isArray(o.scale) ? o.scale : [o.scale ?? 1, o.scale ?? 1], mac = o.macro || null;
  const tile = { value: new Vector2(1 / s[0], 1 / s[1]) }, macro = { value: mac ? new Vector4(1 / mac.size, mac.amount, mac.hue ?? 0, 1) : new Vector4() }, rough = { value: mac?.rough ?? 0 }, wind = { value: o.wind ?? 0 }, trans = { value: o.translucency ?? 0 };
  const st = o.antiTile === 'stochastic' && paramNum('stoch', 1) !== 0, key = `hev${st ? 's' : 'n'}${mac ? 'm' : ''}${o.night ? 'e' : ''}${o.wind ? 'w' : ''}${o.translucency ? 't' : ''}${o.layerBias ? 'b' : ''}`, bias = { value: (o.layerBias ?? 0) * 5e-4 }, stochFar = { value: paramNum('stochfar', 56) };
  m.userData.tiled = { tile, macro, rough };
  m.customProgramCacheKey = () => key;
  if (st) m.defines = { ...m.defines, HEV_STOCHASTIC: '' };
  m.onBeforeCompile = (sh: WebGLProgramParametersWithUniforms) => {
    Object.assign(sh.uniforms, { hevTile: tile, hevMacro: macro, hevMacroRough: rough, hevNoise: HEV.hevNoise, hevTime: HEV.hevTime, hevNight: HEV.hevNight, hevSun: HEV.hevSun, hevWind: wind, hevTrans: trans, hevBias: bias, hevStochFar: stochFar });
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = v.replace('#include <common>', `#include <common>${VERT_PARS}\n${o.wind ? 'uniform float hevWind;' : ''}${o.layerBias ? 'uniform float hevBias;' : ''}`);
    v = v.replace('#include <uv_vertex>', `#include <uv_vertex>
	vHevUv = uv;
	#ifdef USE_MAP
		vMapUv = uv * hevTile;
	#endif
	#ifdef USE_NORMALMAP
		vNormalMapUv = uv * hevTile;
	#endif
	#ifdef USE_ROUGHNESSMAP
		vRoughnessMapUv = uv * hevTile;
	#endif
	#ifdef USE_METALNESSMAP
		vMetalnessMapUv = uv * hevTile;
	#endif
	#ifdef USE_AOMAP
		vAoMapUv = uv * hevTile;
	#endif
	#ifdef USE_EMISSIVEMAP
		vEmissiveMapUv = uv * hevTile;
	#endif
	#ifdef USE_ALPHAMAP
		vAlphaMapUv = uv * hevTile;
	#endif`);
    if (o.wind) v = v.replace('#include <project_vertex>', `
	{
		#ifdef USE_BATCHING
			vec2 hevP = batchingMatrix[3].xz;
		#elif defined( USE_INSTANCING )
			vec2 hevP = instanceMatrix[3].xz;
		#else
			vec2 hevP = modelMatrix[3].xz;
		#endif
		float hevH = max(transformed.y, 0.0), hevA = hevTime * 1.1 + dot(hevP, vec2(0.13, 0.17));
		transformed.xz += hevWind * hevH * 0.1 * (vec2(sin(hevA), cos(hevA * 0.83)) * 0.6 + 0.4 * sin(hevTime * 3.7 + transformed.yx * 1.3 + hevA));
	}
	#include <project_vertex>`);
    if (o.layerBias) v = v.replace('#include <project_vertex>', `#include <project_vertex>
	mvPosition.xyz *= 1.0 - hevBias; gl_Position = projectionMatrix * mvPosition;`); // a képernyőn ugyanott, mélységben kicsit közelebb
    f = f.replace('#include <common>', `#include <common>${FRAG_PARS}\n${o.translucency ? 'uniform vec3 hevSun; uniform float hevTrans;' : ''}`);
    f = f.replace('#include <map_fragment>', `
	#ifdef USE_MAP
		hevPrep(vMapUv);
		diffuseColor *= hevTex(map, vMapUv);
	#elif defined( USE_NORMALMAP )
		hevPrep(vNormalMapUv);
	#endif
	${mac ? `vec2 hevMu = vHevUv * hevMacro.x;
	vec4 hevN1 = texture2D(hevNoise, hevMu), hevN2 = texture2D(hevNoise, hevMu.yx * 4.37 + 0.37);
	float hevM = (hevN1.r - 0.5) * 1.3 + (hevN2.g - 0.5) * 0.7;
	diffuseColor.rgb *= max(vec3(0.05), 1.0 + hevMacro.y * hevM * 1.6 + hevMacro.z * (hevN1.g - 0.5) * vec3(0.35, 0.02, -0.40));` : ''}`);
    f = f.replace('#include <roughnessmap_fragment>', `
	float roughnessFactor = roughness;
	#ifdef USE_ROUGHNESSMAP
		roughnessFactor *= hevTex(roughnessMap, vRoughnessMapUv).g;
	#endif
	${mac ? 'roughnessFactor = clamp(roughnessFactor + hevMacroRough * hevM, 0.05, 1.0);' : ''}`);
    f = f.replace('#include <metalnessmap_fragment>', `
	float metalnessFactor = metalness;
	#ifdef USE_METALNESSMAP
		metalnessFactor *= hevTex(metalnessMap, vMetalnessMapUv).b;
	#endif`);
    f = f.replace('#include <normal_fragment_maps>', `
	#ifdef USE_NORMALMAP_TANGENTSPACE
		vec3 mapN = hevTex(normalMap, vNormalMapUv).xyz * 2.0 - 1.0; mapN.xy *= normalScale; normal = normalize(tbn * mapN);
	#endif`);
    f = f.replace('#include <aomap_fragment>', `
	#ifdef USE_AOMAP
		float ambientOcclusion = (hevTex(aoMap, vAoMapUv).r - 1.0) * aoMapIntensity + 1.0;
		reflectedLight.indirectDiffuse *= ambientOcclusion;
		reflectedLight.indirectSpecular *= ambientOcclusion;
	#endif`);
    if (o.night) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n	totalEmissiveRadiance *= hevNight;');
    if (o.translucency) f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
	#if NUM_DIR_LIGHTS > 0
	{
		// átütő fény: a levél túloldaláról jövő nap, a nézési iránnyal szemben erősebb
		float hevBack = saturate(-dot(normal, directionalLights[0].direction)) * 0.6 + 0.4 * pow(saturate(dot(-geometryViewDir, directionalLights[0].direction)), 4.0);
		reflectedLight.directDiffuse += hevTrans * hevBack * hevSunVis * directionalLights[0].color * material.diffuseColor * vec3(1.05, 1.15, 0.55) * RECIPROCAL_PI;
	}
	#endif`);
    sh.vertexShader = v; sh.fragmentShader = f;
  };
}

/** Általános, méteres UV-jú PBR-anyag. A MeshBuilder UV-ja méter, a scale mondja meg, hány méter egy csempe. */
export function tiledStandard(o: TiledOptions = {}): MeshStandardMaterial {
  const orm = T(o.ormMap), m = new MeshStandardMaterial({
    color: o.color ?? 0xffffff, roughness: o.roughness ?? (orm || o.roughnessMap ? 1 : 0.85), metalness: o.metalness ?? (orm ? 1 : 0), vertexColors: o.vertexColors ?? true,
    map: T(o.map, true), normalMap: T(o.normalMap), roughnessMap: orm ?? T(o.roughnessMap), metalnessMap: orm, aoMap: orm, alphaMap: T(o.alphaMap), emissiveMap: T(o.emissiveMap, true),
    emissive: new Color(o.emissive ?? (o.emissiveMap ? 0xffffff : 0)), emissiveIntensity: o.emissiveIntensity ?? 1, envMapIntensity: o.envMapIntensity ?? 1, aoMapIntensity: o.aoIntensity ?? 1,
    side: o.side ?? FrontSide, transparent: o.transparent ?? false, opacity: o.opacity ?? 1, alphaTest: o.alphaTest ?? 0, depthWrite: o.depthWrite ?? true, flatShading: o.flatShading ?? false,
  });
  if (m.normalMap) m.normalScale.setScalar(o.normalScale ?? 1);
  patch(m, o); return m;
}
/** Lomb, bokor, fűcsomó: kivágott levéltextúra élsimított széllel, átütő napfénnyel, szélmozgással. Az UV 0..1 (nem méter). */
export function foliage(o: TiledOptions & { map: TexIn }): MeshStandardMaterial {
  const m = tiledStandard({ alphaTest: 0.45, side: DoubleSide, roughness: 0.75, translucency: 0.55, wind: 0.12, envMapIntensity: 0.8, ...o });
  m.alphaToCoverage = true; return m;
}
/** Üveg kívülről: tükröz és enyhén áttetsző. Távoli ablakhoz ne ezt, hanem sötét, sima tiledStandardot használj (nem átlátszó = olcsó). */
export function glass(o: { color?: ColorRepresentation; opacity?: number; roughness?: number; side?: Side } = {}): MeshStandardMaterial {
  return new MeshStandardMaterial({ color: o.color ?? 0x1b2422, roughness: o.roughness ?? 0.06, metalness: 0, transparent: true, opacity: o.opacity ?? 0.35, depthWrite: false, side: o.side ?? FrontSide, envMapIntensity: 1.25, vertexColors: true });
}
/**
 * Vezeték: sosem lesz vékonyabb egy képpontnál, helyette halványul, így a távoli felsővezeték nem villódzik.
 * radius: a cső sugara méterben (a csúcsnormálisok mentén vastagítja). Kis szegmensszámú cső (3–5) elég hozzá.
 */
export function wire(o: { radius: number; color?: ColorRepresentation; roughness?: number; metalness?: number; minPx?: number }): Material {
  const m = new MeshStandardMaterial({ color: o.color ?? 0x3b3833, roughness: o.roughness ?? 0.6, metalness: o.metalness ?? 0.6, transparent: true, depthWrite: false, vertexColors: true });
  const r = { value: o.radius }, px = { value: o.minPx ?? 1.15 };
  m.customProgramCacheKey = () => 'hevwire';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { hevRadius: r, hevMinPx: px, hevRes: HEV.hevRes });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float hevRadius, hevMinPx; uniform vec2 hevRes; varying float vHevCov;')
      .replace('#include <project_vertex>', `
	vec4 mvPosition = vec4(transformed, 1.0);
	#ifdef USE_BATCHING
		mvPosition = batchingMatrix * mvPosition;
		mvPosition = viewMatrix * mvPosition;
	#else
		mvPosition = modelViewMatrix * mvPosition;
	#endif
	float hevPx = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * hevRes.y); // egy képpont mérete itt, m
	float hevNeed = max(hevRadius, 0.5 * hevMinPx * hevPx);
	mvPosition.xyz += normalize(transformedNormal) * (hevNeed - hevRadius);
	vHevCov = hevRadius / hevNeed;
	gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHevCov;').replace('#include <opaque_fragment>', 'diffuseColor.a *= clamp(vHevCov * 1.25, 0.0, 1.0);\n#include <opaque_fragment>');
  };
  return m;
}
