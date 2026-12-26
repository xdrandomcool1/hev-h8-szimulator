// Anyagok: stations. UV méterben. Textúra: public/tex/stations (kód: out/kit/make_tex.ts) + render/concrete.
import { DoubleSide, MeshStandardMaterial } from 'three';
import { registerMaterials } from '../materials.ts';
import { glass, tiledStandard } from '../pbr.ts';

/** a peron oldala, széle és lépcsője kívülről is, belülről is látszhat */
const two = <T extends { side: number }>(m: T): T => { m.side = DoubleSide; return m; };
registerMaterials({
  st_asphalt: () => two(tiledStandard({ map: 'stations/asphalt_albedo.webp', normalMap: 'stations/asphalt_normal.webp', ormMap: 'stations/asphalt_orm.webp', scale: 2, antiTile: 'stochastic', macro: { size: 8, amount: 0.18, hue: 0.08 }, layerBias: 1 })),
  st_paver: () => two(tiledStandard({ map: 'stations/paver_albedo.webp', normalMap: 'stations/paver_normal.webp', ormMap: 'stations/paver_orm.webp', scale: 1.2, antiTile: 'none', macro: { size: 6, amount: 0.12, hue: 0.06 }, layerBias: 1 })),
  st_concrete: () => two(tiledStandard({ map: 'render/concrete_albedo.webp', normalMap: 'render/concrete_normal.webp', ormMap: 'render/concrete_orm.webp', scale: 2.2, antiTile: 'stochastic', macro: { size: 6, amount: 0.12 } })),
  st_tactile: () => tiledStandard({ map: 'stations/tactile_albedo.webp', normalMap: 'stations/tactile_normal.webp', ormMap: 'stations/tactile_orm.webp', scale: 0.4, antiTile: 'none', layerBias: 2 }),
  st_paint: () => two(tiledStandard({ roughness: 0.62, metalness: 0, layerBias: 2 })),
  st_metal: () => tiledStandard({ roughness: 0.48, metalness: 0.35, macro: { size: 2.2, amount: 0.1, hue: 0.08, rough: 0.08 } }),
  st_glass: () => glass({ color: 0x8aa0a8, opacity: 0.22, roughness: 0.06, side: DoubleSide }),
  st_glass_dark: () => tiledStandard({ roughness: 0.08, metalness: 0, color: 0x1c2428 }),
  st_blue: () => tiledStandard({ roughness: 0.42, metalness: 0.08, color: 0x1f5fae }),
  st_lamp: () => tiledStandard({ roughness: 0.35, metalness: 0.05, color: 0xf2e6c8, emissive: 0xffd9a0, emissiveIntensity: 1.4, night: true }),
  st_wood: () => tiledStandard({ map: 'track/wood_albedo.webp', normalMap: 'track/wood_normal.webp', ormMap: 'track/wood_orm.webp', scale: [1, 1], color: 0xc4b49a }),
  st_bin: () => new MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.55, metalness: 0.12, vertexColors: true }),
});
