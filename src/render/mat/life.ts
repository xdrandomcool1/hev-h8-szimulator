// Élő réteg anyagai: járművek, lámpák, útra vetülő fény.
import { AdditiveBlending, type Material, MeshStandardMaterial, ShaderMaterial, type WebGLProgramParametersWithUniforms } from 'three';
import { registerMaterials } from '../materials.ts';
import { HEV } from '../shared.ts';

/** Meglévő onBeforeCompile (pára, árnyék) után még egy lépés. */
function extend(m: Material, key: string, f: (s: WebGLProgramParametersWithUniforms) => void): Material {
  const old = m.onBeforeCompile, k = m.customProgramCacheKey.bind(m); m.onBeforeCompile = function (this: Material, s, r) { old.call(this, s, r); f(s); }; m.customProgramCacheKey = () => `${k()}|${key}`; return m;
}
registerMaterials({
  life_car: () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.25, envMapIntensity: 1.1 }),
  life_carlight: () => { const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0 }); return extend(m, 'autolampa', (s) => { s.uniforms.hevNight = HEV.hevNight; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float hevNight;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (0.25 + 5.0 * hevNight);'); }); },
  life_beam: () => new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false, uniforms: { hevNight: HEV.hevNight }, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
    vertexShader: 'varying vec2 vP; void main() { vP = uv; vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * p; }',
    fragmentShader: 'varying vec2 vP; uniform float hevNight; void main() { float d = vP.y, x = (vP.x - 0.5) * 2.0, w = 0.22 + d * 0.78, a = exp(-pow(x / w, 2.0) * 2.2) * smoothstep(0.0, 0.10, d) * pow(1.0 - d, 1.7); gl_FragColor = vec4(vec3(1.0, 0.92, 0.74) * a * 0.34 * hevNight, 1.0); }' }),
});
