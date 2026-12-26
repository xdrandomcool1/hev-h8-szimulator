// Az MXA anyagai. Minden csúcs hordozza a színét (négyzetesen kódolva, benne az AO), a festékjelet (alfa: 0 = a szerelvény zöldje) és a felületét
// (aSurf: érdesség, fémesség, belső tér, lámpaazonosító), így az összes fényezett, belső és alváz-rész egyetlen anyag, egyetlen rajzolási hívás.
import { Color, CustomBlending, DoubleSide, type Material, MeshBasicMaterial, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import type { Livery } from '../core/types.ts';
import { HEV } from '../render/shared.ts';
import { upholstery, rubberFloor } from './textures.ts';

/** B: fotókról (911, 912 – 2023–2026; ill. 994, 1150 sötétebb zöldje); albedó, nem a fényben látott szín */
export const LIVERY: Record<Livery, number> = { turquoise: 0x0a7a5c, dark: 0x0b6044 };
const VP = 'attribute vec4 aSurf; varying vec4 vSurf; varying vec2 vMxaUv;\n', V = '\nvSurf = aSurf; vMxaUv = uv;\n', FP = 'varying vec4 vSurf; varying vec2 vMxaUv;\n';
type Patch = { uniforms?: Record<string, { value: unknown }>; pars?: string; color: string; emissive?: string; normal?: string; out?: string };

function patched(m: MeshStandardMaterial, key: string, p: Patch): MeshStandardMaterial {
  m.customProgramCacheKey = () => `mxa-${key}`;
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, p.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VP}`).replace('#include <uv_vertex>', `#include <uv_vertex>${V}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${FP}${p.pars ?? ''}`);
    f = f.replace('#include <color_fragment>', p.color).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;');
    if (p.emissive) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${p.emissive}`);
    if (p.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.normal}`);
    if (p.out) f = f.replace('#include <opaque_fragment>', p.out);
    s.fragmentShader = f;
  };
  return m;
}
/** a belső világítás ereje (sugárzó hányad), ha ég */
const CABIN = 0.30;
const cabin = (on: boolean) => ({ value: on ? CABIN : 0 });
const cache = new Map<string, Material>();
const once = <T extends Material>(k: string, f: () => T): T => { let m = cache.get(k); if (!m) { m = f(); m.name = `mxa-${k}`; cache.set(k, m); } return m as T; };

/** fényezés + belső + alváz */
export const solid = (l: Livery, light: boolean): Material => once(`solid-${l}-${light}`, () => patched(new MeshStandardMaterial({ vertexColors: true }), 'solid', {
  uniforms: { uLivery: { value: new Color(LIVERY[l]) }, uCabin: cabin(light), hevNoise: HEV.hevNoise }, pars: 'uniform vec3 uLivery; uniform float uCabin; uniform sampler2D hevNoise;\n',
  color: `vec4 mxaN = texture2D(hevNoise, vMxaUv * vec2(0.21, 0.13)), mxaS = texture2D(hevNoise, vMxaUv * vec2(1.7, 0.09) + 0.31);
	float mxaOut = 1.0 - vSurf.z, mxaPaint = 1.0 - vColor.a;
	diffuseColor.rgb *= vColor.rgb * vColor.rgb * mix(uLivery, vec3(1.0), vColor.a);
	diffuseColor.rgb *= 1.0 + mxaOut * ((mxaN.r - 0.5) * 0.16 + (mxaS.g - 0.5) * 0.12);`,
  normal: '	normal = normalize(normal + (texture2D(hevNoise, vMxaUv * vec2(0.33, 0.27)).rgb - 0.5) * mix(0.012, 0.030, mxaPaint));\n	roughnessFactor = clamp(roughnessFactor + mxaOut * (mxaN.g - 0.5) * 0.22, 0.03, 1.0);',
  emissive: '	totalEmissiveRadiance += diffuseColor.rgb * uCabin * vSurf.z;',
}));
export const fabric = (light: boolean): Material => once(`fabric-${light}`, () => patched(new MeshStandardMaterial({ vertexColors: true, map: upholstery() }), 'fabric', { uniforms: { uCabin: cabin(light) }, pars: 'uniform float uCabin;\n', color: '	diffuseColor.rgb *= vColor.rgb * vColor.rgb;', emissive: '	totalEmissiveRadiance += diffuseColor.rgb * uCabin;' }));
export const floor = (light: boolean): Material => once(`floor-${light}`, () => patched(new MeshStandardMaterial({ vertexColors: true, map: rubberFloor() }), 'fabric', { uniforms: { uCabin: cabin(light) }, pars: 'uniform float uCabin;\n', color: '	diffuseColor.rgb *= vColor.rgb * vColor.rgb;', emissive: '	totalEmissiveRadiance += diffuseColor.rgb * uCabin;' }));
/** üveg: az átlátszatlanság csak a színezésre hat, a tükröződés teljes erővel rajzolódik rá (előszorzott keverés) */
export const glass = (): Material => once('glass', () => patched(new MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, envMapIntensity: 1.0 }), 'glass', {
  color: '	diffuseColor.rgb = vColor.rgb * vColor.rgb * 0.25; diffuseColor.a = vColor.a;',
  out: `	vec3 mxaSpec = reflectedLight.directSpecular + reflectedLight.indirectSpecular; float mxaF = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 5.0);
	gl_FragColor = vec4((reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * diffuseColor.a + mxaSpec * 1.6, mix(diffuseColor.a, 0.92, mxaF));`,
}));
/** matricák és feliratok: szerelvényenként saját atlasz */
export const decal = (map: Texture, light: boolean): Material => patched(new MeshStandardMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'decal', { uniforms: { uCabin: cabin(light) }, pars: 'uniform float uCabin;\n', color: '	diffuseColor.rgb *= vColor.rgb * vColor.rgb;\n	if (diffuseColor.a < 0.02) discard;', emissive: '	totalEmissiveRadiance += diffuseColor.rgb * uCabin * vSurf.z;' });
/** lámpák: uLamp[id] a sugárzás ereje. 0/7 első/hátsó fehér, 1/8 első/hátsó vörös, 2 utastér, 3 narancs, 4 vörös (légfék), 5 kék (rögzítőfék) */
export const lamp = (level: Float32Array): Material => patched(new MeshStandardMaterial({ vertexColors: true }), 'lamp', { uniforms: { uLamp: { value: level } }, pars: 'uniform float uLamp[9];\n', color: `	diffuseColor.rgb *= vColor.rgb * vColor.rgb;
	int mxaId = int(vSurf.w * 255.0 + 0.5); float mxaGlow = 1.0; // fényszóró: bordázott búra, középen az izzó
	if (mxaId < 2 || mxaId > 6) {
		float mxaR = clamp((vMxaUv.y - 0.068) / 0.06, 0.0, 1.0), mxaRib = cos(vMxaUv.x / 0.35 * 18.0) * mxaR;
		mxaGlow = 0.22 + 1.6 * exp(-mxaR * mxaR * 7.0) + 0.16 * mxaRib; diffuseColor.rgb *= 0.72 + 0.28 * mxaRib;
		if (mxaId == 0 || mxaId == 7) diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.66, 0.70), mxaR);
	}`, emissive: '	totalEmissiveRadiance += vColor.rgb * vColor.rgb * uLamp[mxaId] * mxaGlow * (mxaId == 0 || mxaId == 7 ? vec3(1.0, 0.88, 0.68) : vec3(1.0)); diffuseColor.rgb *= 0.55;' });
/** csak árnyékot vet */
export const shadowOnly = (): Material => once('shadow', () => new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide }));
