// Példányosítható megálló-berendezés. Origó a peron tetején; X jobbra, Y fel, −Z a vágány felé (a kit így forgat).
import { BufferAttribute, BufferGeometry } from 'three';
import { MeshBuilder } from '../../core/mesh.ts';
import { getMaterial } from '../materials.ts';
import { type ModelLod, registerModels } from '../models.ts';
import { BENCH_D, BENCH_H, BENCH_W, BIN_H, BIN_R, CANOPY_D, CANOPY_H, CANOPY_W, GLASS_D, GLASS_H, GLASS_W, LAMP_ARM, LAMP_H, SIGN_H, SIGN_POLE_H, SIGN_W, TT_H, TT_POLE_H, TT_W } from '../../stations/kit/dims.ts';

function geo(m: { position: Float32Array; normal: Float32Array; uv: Float32Array; color?: Uint8Array; index: Uint32Array }): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.position, 3)); g.setAttribute('normal', new BufferAttribute(m.normal, 3)); g.setAttribute('uv', new BufferAttribute(m.uv, 2));
  g.setAttribute('color', new BufferAttribute(m.color ?? new Uint8Array(m.position.length).fill(255), 3, true)); g.setIndex(new BufferAttribute(m.index, 1)); g.computeBoundingSphere();
  return g;
}
function parts(f: (b: MeshBuilder) => void, cast = true): ModelLod['parts'] {
  const b = new MeshBuilder(); b.use('st_metal'); f(b);
  return b.build().meshes.map((m) => ({ geometry: geo(m), material: getMaterial(m.material), cast: m.cast && cast }));
}
const lod = (to: number, f: (b: MeshBuilder) => void, cast = true): ModelLod => ({ to, parts: parts(f, cast) });

function bench(b: MeshBuilder, green: boolean): void {
  const w = BENCH_W, d = BENCH_D, seat = 0.44;
  b.use('st_metal'); b.hex(green ? 0x2f6b38 : 0x2a2c2e);
  for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) {
    b.cyl([x, 0, d / 2 - 0.06], [x, seat, d / 2 - 0.06], 0.022, 0.022, 8);
    b.cyl([x, 0, -d / 2 + 0.06], [x, seat + 0.38, -d / 2 + 0.06], 0.022, 0.022, 8);
    b.cyl([x, seat, d / 2 - 0.06], [x, seat, -d / 2 + 0.06], 0.018, 0.018, 6);
  }
  b.use('st_wood'); b.hex(green ? 0x3d7a42 : 0x4a3a2c);
  for (let i = 0; i < 4; i++) b.box(0, seat, -d / 2 + 0.08 + i * 0.12, w - 0.06, 0.028, 0.09, 'b');
  for (let i = 0; i < 3; i++) b.box(0, seat + 0.08 + i * 0.12, -d / 2 + 0.05, w - 0.06, 0.028, 0.08, 'b');
}

function bin(b: MeshBuilder): void {
  b.use('st_bin'); b.hex(0x3f8a3a);
  b.cyl([0, 0, 0], [0, BIN_H - 0.08, 0], BIN_R, BIN_R * 0.96, 12);
  b.cyl([0, BIN_H - 0.08, 0], [0, BIN_H, 0], BIN_R * 1.04, BIN_R * 1.04, 12);
  b.use('st_metal'); b.hex(0x2a2c2e); b.cyl([0, BIN_H, 0], [0, BIN_H + 0.03, 0], 0.04, 0.04, 8);
}

function lamp(b: MeshBuilder): void {
  b.use('st_metal'); b.hex(0x8a908c);
  b.cyl([0, 0, 0], [0, LAMP_H, 0], 0.07, 0.045, 8);
  b.cyl([0, LAMP_H, 0], [0, LAMP_H + 0.08, -LAMP_ARM], 0.03, 0.025, 6);
  b.box(0, LAMP_H - 0.02, -LAMP_ARM - 0.12, 0.22, 0.08, 0.48, '');
  b.use('st_lamp'); b.color(1); b.box(0, LAMP_H - 0.06, -LAMP_ARM - 0.12, 0.16, 0.03, 0.36, 't');
}

function signPole(b: MeshBuilder): void {
  b.use('st_metal'); b.hex(0x6a706c);
  b.cyl([0, 0, 0], [0, SIGN_POLE_H + SIGN_H / 2, 0], 0.035, 0.03, 8);
}

function timetable(b: MeshBuilder): void {
  b.use('st_metal'); b.hex(0x5a605c);
  b.cyl([0, 0, 0], [0, TT_POLE_H, 0], 0.03, 0.028, 8);
  b.use('st_metal'); b.hex(0x3a4044);
  b.box(0, TT_POLE_H - TT_H - 0.04, 0, TT_W + 0.04, 0.04, 0.06, '');
}

function shelterGlass(b: MeshBuilder): void {
  const w = GLASS_W, d = GLASS_D, h = GLASS_H, t = 0.045;
  b.use('st_metal'); b.hex(0x2c3034);
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) b.box(x, 0, z, t, h, t, 'b');
  b.box(0, h, 0, w + 0.08, 0.06, d + 0.08, '');
  b.box(0, h - 0.08, d / 2, w, 0.05, t, '');
  b.box(-w / 2, 0.9, 0, t, 0.05, d, ''); b.box(w / 2, 0.9, 0, t, 0.05, d, '');
  b.use('st_blue'); b.hex(0xd8d2c4);
  b.quad([-w / 2 + 0.18, 0.55, d / 2 - 0.02], [w / 2 - 0.18, 0.55, d / 2 - 0.02], [w / 2 - 0.18, h - 0.28, d / 2 - 0.02], [-w / 2 + 0.18, h - 0.28, d / 2 - 0.02]);
  b.use('st_glass'); b.color(1);
  b.quad([-w / 2 + 0.04, 0.08, d / 2], [w / 2 - 0.04, 0.08, d / 2], [w / 2 - 0.04, h - 0.1, d / 2], [-w / 2 + 0.04, h - 0.1, d / 2]);
  b.quad([-w / 2, 0.08, d / 2 - 0.04], [-w / 2, h - 0.1, d / 2 - 0.04], [-w / 2, h - 0.1, -d / 2 + 0.04], [-w / 2, 0.08, -d / 2 + 0.04]);
  b.quad([w / 2, 0.08, -d / 2 + 0.04], [w / 2, h - 0.1, -d / 2 + 0.04], [w / 2, h - 0.1, d / 2 - 0.04], [w / 2, 0.08, d / 2 - 0.04]);
}

function shelterCanopy(b: MeshBuilder): void {
  const w = CANOPY_W, d = CANOPY_D, h = CANOPY_H, t = 0.05;
  b.use('st_metal'); b.hex(0x4a524c);
  for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) {
    b.cyl([x, 0, d / 2 - 0.08], [x, h, d / 2 - 0.08], 0.04, 0.035, 8);
    b.cyl([x, 0, -d / 2 + 0.08], [x, h - 0.12, -d / 2 + 0.08], 0.04, 0.035, 8);
  }
  b.box(0, h - 0.06, 0, w + 0.1, 0.07, d + 0.12, '');
  b.hex(0x3d4540); b.box(0, 0.15, d / 2 - 0.04, w - 0.1, h - 0.35, 0.04, '');
}

registerModels({
  st_bench_green: () => [lod(90, (b) => bench(b, true)), lod(280, (b) => { b.use('st_metal'); b.hex(0x2f6b38); b.box(0, 0, 0, BENCH_W, 0.46, BENCH_D, 'b'); }, true)],
  st_bench_dark: () => [lod(90, (b) => bench(b, false)), lod(280, (b) => { b.use('st_metal'); b.hex(0x2a2c2e); b.box(0, 0, 0, BENCH_W, 0.46, BENCH_D, 'b'); }, true)],
  st_bin: () => [lod(80, bin), lod(240, (b) => { b.use('st_bin'); b.hex(0x3f8a3a); b.cyl([0, 0, 0], [0, BIN_H, 0], BIN_R, BIN_R, 8); })],
  st_lamp: () => [lod(120, lamp), lod(500, (b) => { b.use('st_metal'); b.hex(0x8a908c); b.cyl([0, 0, 0], [0, LAMP_H, 0], 0.07, 0.045, 6); b.box(0, LAMP_H - 0.02, -LAMP_ARM * 0.5, 0.18, 0.08, LAMP_ARM, ''); })],
  // tető alatti fénycsöves lámpatest; origó a rögzítés síkjában, lefelé lóg
  st_tube: () => [lod(400, (b) => { b.use('st_metal'); b.hex(0xd4d7d6); b.box(0, -0.07, 0, 0.2, 0.07, 1.56, 'b'); b.use('st_lamp'); b.color(1); b.box(0, -0.1, 0, 0.15, 0.03, 1.5, 't'); })],
  st_sign: () => [lod(160, signPole), lod(600, (b) => { b.use('st_metal'); b.hex(0x6a706c); b.cyl([0, 0, 0], [0, SIGN_POLE_H, 0], 0.035, 0.03, 6); })],
  st_timetable: () => [lod(80, timetable), lod(220, (b) => { b.use('st_metal'); b.hex(0x5a605c); b.cyl([0, 0, 0], [0, TT_POLE_H, 0], 0.03, 0.028, 6); })],
  st_shelter_glass: () => [lod(140, shelterGlass), lod(400, (b) => { b.use('st_metal'); b.hex(0x2c3034); b.box(0, 0, 0, GLASS_W, GLASS_H, GLASS_D, 'b'); })],
  st_shelter_canopy: () => [lod(140, shelterCanopy), lod(400, (b) => { b.use('st_metal'); b.hex(0x4a524c); b.box(0, CANOPY_H - 0.06, 0, CANOPY_W, 0.08, CANOPY_D, ''); for (const x of [-CANOPY_W / 2 + 0.08, CANOPY_W / 2 - 0.08]) b.cyl([x, 0, 0], [x, CANOPY_H, 0], 0.04, 0.035, 6); })],
}, {
  st_tube: [{ x: 0, y: -0.28, z: 0, color: 0xf3f0e2, intensity: 0.34, range: 17 }],
  st_lamp: [{ x: 0, y: LAMP_H - 0.04, z: -LAMP_ARM - 0.12, color: 0xffd9a0, intensity: 1, range: 22 }],
});
