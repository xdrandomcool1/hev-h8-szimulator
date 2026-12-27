// Élő réteg anyagai: járművek, lámpák, útra vetülő fény.
import { AdditiveBlending, type Material, MeshStandardMaterial, ShaderMaterial, type WebGLProgramParametersWithUniforms } from 'three';
import { registerMaterials } from '../materials.ts';
import { HEV } from '../shared.ts';

/** Meglévő onBeforeCompile (pára, árnyék) után még egy lépés. */
function extend(m: Material, key: string, f: (s: WebGLProgramParametersWithUniforms) => void): Material {
  const old = m.onBeforeCompile, k = m.customProgramCacheKey.bind(m); m.onBeforeCompile = function (this: Material, s, r) { old.call(this, s, r); f(s); }; m.customProgramCacheKey = () => `${k()}|${key}`; return m;
}
/** Karosszéria: a példányszín csak a fényezést festi (uv.x = 0); az érdesség csúcsonként jön (uv.y). roll: a kerekek a példány aRoll szögével forognak. */
function carPaint(roll: boolean): Material {
  return extend(new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.3, envMapIntensity: 1.15 }), `auto${roll ? 'r' : ''}`, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vCarS;${roll ? '\nattribute vec2 aWheel; attribute float aRoll;' : ''}`).replace('#include <color_vertex>', '#include <color_vertex>\nif (uv.x > 0.5) vColor.rgb = color;\nvCarS = uv;');
    if (roll) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat carC = cos(aRoll), carS = sin(aRoll); if (aWheel.y > 0.0) objectNormal.yz = vec2(objectNormal.y * carC - objectNormal.z * carS, objectNormal.y * carS + objectNormal.z * carC);').replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aWheel.y > 0.0) { vec2 q = transformed.yz - aWheel.yx; transformed.yz = aWheel.yx + vec2(q.x * carC - q.y * carS, q.x * carS + q.y * carC); }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCarS;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vCarS.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vCarS.x > 1.5 ? 0.85 : vCarS.x < 0.5 ? 0.3 : 0.0;');
  });
}
registerMaterials({
  life_car: () => carPaint(false), life_car_roll: () => carPaint(true),
  life_carlight: () => { const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0 }); return extend(m, 'autolampa', (s) => { s.uniforms.hevNight = HEV.hevNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBrake;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = color;\nvBrake = 0.0;\n#ifdef USE_INSTANCING_COLOR\nvBrake = smoothstep(0.5, 0.9, instanceColor.g);\n#endif'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float hevNight; varying float vBrake;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float tail = step(vColor.g * 6.0, vColor.r); totalEmissiveRadiance += vColor.rgb * mix(0.35 + 5.0 * hevNight, 0.05 + 1.4 * hevNight + 1.7 * vBrake, tail); }'); }); },
  life_beam: () => new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false, uniforms: { hevNight: HEV.hevNight }, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
    vertexShader: 'varying vec2 vP; void main() { vP = uv; vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * p; }',
    fragmentShader: 'varying vec2 vP; uniform float hevNight; void main() { float d = vP.y, x = (vP.x - 0.5) * 2.0, w = 0.22 + d * 0.78, a = exp(-pow(x / w, 2.0) * 2.2) * smoothstep(0.0, 0.10, d) * pow(1.0 - d, 1.7); gl_FragColor = vec4(vec3(1.0, 0.92, 0.74) * a * 0.34 * hevNight, 1.0); }' }),
});
