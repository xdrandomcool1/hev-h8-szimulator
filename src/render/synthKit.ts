// A szintetikus terhelés anyagai és modelljei (csak ?synth=1 mellett töltődik be).
import { BufferAttribute, BufferGeometry, MeshStandardMaterial } from 'three';
import { MeshBuilder } from '../core/mesh.ts';
import { registerMaterials } from './materials.ts';
import { registerModels } from './models.ts';
import { tiledStandard, wire } from './pbr.ts';
import { rng } from '../core/rng.ts';

const geo = (f: (b: MeshBuilder) => void): BufferGeometry => { const b = new MeshBuilder(); b.use('x'); f(b); const m = b.build().meshes[0], g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(m.position, 3)); g.setAttribute('normal', new BufferAttribute(m.normal, 3)); g.setAttribute('uv', new BufferAttribute(m.uv, 2)); g.setAttribute('color', new BufferAttribute(m.color!, 3, true)); g.setIndex(new BufferAttribute(m.index, 1)); return g; };
export function registerSynth(): void {
  const c = { map: 'render/concrete_albedo.webp', normalMap: 'render/concrete_normal.webp', ormMap: 'render/concrete_orm.webp' };
  registerMaterials({
    synth_fal: () => tiledStandard({ ...c, scale: 2.5, antiTile: 'stochastic', macro: { size: 6, amount: 0.15 } }), synth_teto: () => tiledStandard({ ...c, color: 0x9a5540, scale: 1.5 }), synth_keret: () => tiledStandard({ color: 0xf0f0ea, roughness: 0.5 }),
    synth_uveg: () => tiledStandard({ color: 0x20282c, roughness: 0.08 }), synth_vezetek: () => wire({ radius: 0.006 }),
  });
  const leaf = tiledStandard({ color: 0x4a6a2c, roughness: 0.9, wind: 0.1, translucency: 0.4, side: 2 }), bark = new MeshStandardMaterial({ color: 0x5a4a3a, roughness: 1, vertexColors: true });
  const tree = (n: number) => geo((b) => { const r = rng(5); for (let i = 0; i < n; i++) { const a = r() * 6.28, h = 2 + r() * 6, R = Math.sqrt(Math.max(0.05, 1 - ((h - 5) / 3.4) ** 2)) * 2.4 * Math.sqrt(r()), s = 7 / Math.sqrt(n), k = 0.6 + r() * 0.4; b.color(k, k, k); b.at(Math.cos(a) * R, h, Math.sin(a) * R, () => b.quad([-s / 2, 0, 0], [s / 2, 0, 0], [s / 2, s * 0.8, s * 0.3], [-s / 2, s * 0.8, s * 0.3]), r() * 6.28); } });
  registerModels({
    synth_fa: () => [{ to: 60, parts: [{ geometry: tree(700), material: leaf, cast: true }, { geometry: geo((b) => b.cyl([0, 0, 0], [0, 4, 0], 0.18, 0.1, 8, false)), material: bark, cast: true }] }, { to: 220, parts: [{ geometry: tree(130), material: leaf, cast: true }] }, { to: 2600, parts: [{ geometry: tree(14), material: leaf, cast: false }] }],
    synth_alj: () => [{ to: 60, parts: [{ geometry: geo((b) => { b.box(0, -0.36, 0, 2.5, 0.2, 0.26); for (const x of [-0.86, -0.64, 0.64, 0.86]) b.box(x, -0.17, 0, 0.1, 0.05, 0.1).cyl([x, -0.13, 0], [x, -0.08, 0], 0.02, 0.02, 6); }), material: bark, cast: false }] }, { to: 420, parts: [{ geometry: geo((b) => b.box(0, -0.36, 0, 2.5, 0.2, 0.26, 'bns')), material: bark, cast: false }] }],
    synth_oszlop: () => [{ to: 1800, parts: [{ geometry: geo((b) => { b.cyl([0, -0.5, 0], [0, 7, 0], 0.14, 0.1, 8); b.cyl([0, 6.2, 0], [2.4, 6.5, 0], 0.03, 0.03, 6); }), material: bark, cast: true }] }],
  }, { synth_oszlop: [{ x: 1.4, y: 6.6, z: 0, color: 0xffc27a, range: 24 }] });
}
