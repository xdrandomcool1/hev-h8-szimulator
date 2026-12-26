// A pálya anyagai. Az UV méterben értendő, kivéve a sínt: ott u az atlasz helye (lásd tools/tex/track.ts).
import { registerMaterials } from '../materials.ts';
import { tiledStandard, wire } from '../pbr.ts';
import '../dyn/crossings.ts';
import { MeshBasicMaterial } from 'three';

registerMaterials({
  trk_ballast: () => tiledStandard({ map: 'track/ballast_albedo.webp', normalMap: 'track/ballast_normal.webp', ormMap: 'track/ballast_orm.webp', color: 0xd2d3d8, scale: 1.8, antiTile: 'stochastic', macro: { size: 11, amount: 0.16, hue: 0.12 }, normalScale: 1.15 }),
  trk_rail: () => tiledStandard({ map: 'track/rail_albedo.webp', ormMap: 'track/rail_orm.webp', scale: 1, envMapIntensity: 0.9 }),
  trk_wood: () => tiledStandard({ map: 'track/wood_albedo.webp', normalMap: 'track/wood_normal.webp', ormMap: 'track/wood_orm.webp', scale: [1, 1] }),
  trk_conc: () => tiledStandard({ map: 'render/concrete_albedo.webp', normalMap: 'render/concrete_normal.webp', ormMap: 'render/concrete_orm.webp', scale: 1.5, macro: { size: 6, amount: 0.22, hue: 0.12 } }),
  trk_steel: () => tiledStandard({ roughness: 0.62, metalness: 0.12, macro: { size: 2.4, amount: 0.16, hue: 0.12, rough: 0.12 } }),
  /** égő jelzőlámpa: a csúcsszín világít */
  trk_lamp: () => { const m = new MeshBasicMaterial({ vertexColors: true, toneMapped: false }); m.color.setScalar(1.6); return m; },
  trk_wire: () => wire({ radius: 0.0065, color: 0x2b2622, minPx: 1.1 }),
});
