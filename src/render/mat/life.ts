// Élő réteg anyagai: emberek (járás a csúcsshaderben), járművek, lámpák, útra vetülő fény.
import { AdditiveBlending, type Material, MeshStandardMaterial, ShaderMaterial, type WebGLProgramParametersWithUniforms } from 'three';
import { registerMaterials } from '../materials.ts';
import { HEV } from '../shared.ts';

/** Meglévő onBeforeCompile (pára, árnyék) után még egy lépés. */
function extend(m: Material, key: string, f: (s: WebGLProgramParametersWithUniforms) => void): Material {
  const old = m.onBeforeCompile, k = m.customProgramCacheKey.bind(m); m.onBeforeCompile = function (this: Material, s, r) { old.call(this, s, r); f(s); }; m.customProgramCacheKey = () => `${k()}|${key}`; return m;
}
registerMaterials({
  life_person: () => extend(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }), 'ember', (s) => {
    // aWalk: x = fázis (rad), y = járás erőssége, z = nadrág/haj/bőr magja
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute float aPart; attribute vec3 aLimb; attribute vec3 aWalk;
vec3 hevPick(float k) { float h = fract(aWalk.z * (3.7 + k * 5.3) + k * 0.37);
  if (k < 1.5) return h < 0.4 ? vec3(0.028, 0.036, 0.062) : h < 0.65 ? vec3(0.02) : h < 0.85 ? vec3(0.11, 0.095, 0.075) : vec3(0.06, 0.065, 0.07);
  if (k < 2.5) return mix(vec3(0.52, 0.31, 0.21), vec3(0.62, 0.41, 0.30), h);
  if (k < 3.5) return h < 0.35 ? vec3(0.018, 0.013, 0.01) : h < 0.7 ? vec3(0.055, 0.03, 0.016) : h < 0.85 ? vec3(0.2, 0.13, 0.06) : vec3(0.3);
  return h < 0.6 ? vec3(0.02) : vec3(0.4); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float hevA = sin(aWalk.x) * aLimb.y * aLimb.z * aWalk.y * 0.52, hevC = cos(hevA), hevS = sin(hevA); objectNormal.yz = mat2(hevC, hevS, -hevS, hevC) * objectNormal.yz;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec2 q = vec2(transformed.y - aLimb.x, transformed.z); q = mat2(hevC, hevS, -hevS, hevC) * q; transformed.yz = q + vec2(aLimb.x, 0.0); transformed.y += abs(cos(aWalk.x)) * 0.022 * aWalk.y; }`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nif (aPart > 0.5) vColor.rgb = hevPick(aPart);');
  }),
  life_car: () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.25, envMapIntensity: 1.1 }),
  life_carlight: () => { const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0 }); return extend(m, 'autolampa', (s) => { s.uniforms.hevNight = HEV.hevNight; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float hevNight;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (0.25 + 5.0 * hevNight);'); }); },
  life_beam: () => new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false, uniforms: { hevNight: HEV.hevNight }, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
    vertexShader: 'varying vec2 vP; void main() { vP = uv; vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * p; }',
    fragmentShader: 'varying vec2 vP; uniform float hevNight; void main() { float d = vP.y, x = (vP.x - 0.5) * 2.0, w = 0.22 + d * 0.78, a = exp(-pow(x / w, 2.0) * 2.2) * smoothstep(0.0, 0.10, d) * pow(1.0 - d, 1.7); gl_FragColor = vec4(vec3(1.0, 0.92, 0.74) * a * 0.34 * hevNight, 1.0); }' }),
});
