// Anyagok: terep, utak, növényzet, víz. Kulcsok: env_ground, env_road, env_paint, env_leaf, env_grass, env_water
import { Color, MeshStandardMaterial } from 'three';
import { registerMaterials } from '../materials.ts';
import { foliage } from '../pbr.ts';
import { HEV } from '../shared.ts';
import { envMaterial, groundMaterial } from './envArray.ts';

function water(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: new Color(0x2c3a30), roughness: 0.08, metalness: 0, vertexColors: true });
  m.customProgramCacheKey = () => 'env_water';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { hevNoise: HEV.hevNoise, hevTime: HEV.hevTime });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEnvP;').replace('#include <uv_vertex>', '#include <uv_vertex>\n	vEnvP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D hevNoise; uniform float hevTime; varying vec3 vEnvP;')
      .replace('#include <normal_fragment_maps>', `{ vec2 p = vEnvP.xz * 0.12; vec3 a = texture2D(hevNoise, p + hevTime * 0.012).rgb, b = texture2D(hevNoise, p * 1.7 - hevTime * 0.009).rgb; normal = normalize(normal + (viewMatrix * vec4(a.r - 0.5 + b.g - 0.5, 0.0, a.g - 0.5 + b.r - 0.5, 0.0)).xyz * 0.35); }`);
  };
  return m;
}
/** Lombatlasz. A gömbszerű csúcsnormálist a hátlapon sem fordítjuk meg, különben a lapok fele fekete lenne. */
function leaf(wind: number): MeshStandardMaterial {
  const m = foliage({ map: 'terrain/leaf.webp', wind, alphaTest: 0.4 }), f = m.onBeforeCompile, k = m.customProgramCacheKey();
  m.customProgramCacheKey = () => k + '|env_leaf';
  m.onBeforeCompile = (sh, r) => { f.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n	normal = normalize(vNormal);'); };
  return m;
}
registerMaterials({
  env_ground: groundMaterial,
  env_road: () => envMaterial({ bias: 1, macro: 0.3, normal: 0.8 }),
  env_paint: () => envMaterial({ bias: 3, macro: 0.1, normal: 0.3 }),
  env_leaf: () => leaf(0.1), env_leaf_static: () => leaf(0),
  env_water: water,
});
