// A kész modell (public/models/mxa.glb) méretei az ADATLAP 3. fejezetéhez, ± 1 cm; a kocsik illesztése a pályára; háromszögkeret.
import fs from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { TrackLineData } from '../src/core/types.ts';
import { TrackPath } from '../src/core/track.ts';
import { CAB, CONSIST, FRONT, MXA } from '../src/vehicle/dims.ts';
import { BONE, BONES, parseGlb, unitGeometry } from '../src/vehicle/model.ts';
import { carMatrix, chordMatrix, PANTO_WORK_Y, pantoPose, unitNumbers } from '../src/vehicle/train.ts';

const b = fs.readFileSync(new URL('../public/models/mxa.glb', import.meta.url)), raw = parseGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), X = raw.extras;
/** befoglaló a megadott csúcsokra */
function box(mesh: string, keep: (p: Vector3, bone: number, mat: string, green: boolean) => boolean): { min: Vector3; max: Vector3 } {
  const min = new Vector3(1e9, 1e9, 1e9), max = min.clone().negate(), p = new Vector3();
  for (const q of raw.meshes.get(mesh)!) for (let i = 0; i < q.position.length / 3; i++) { p.fromArray(q.position, i * 3); if (keep(p, q.bone[i * 4], q.material, q.color[i * 4 + 3] === 0)) { min.min(p); max.max(p); } }
  return { min, max };
}
const cm = (v: number, want: number) => expect(Math.abs(v - want), `${v.toFixed(4)} ↔ ${want}`).toBeLessThanOrEqual(0.0101);
/** a szekrény zöld lemezei az esővető alatt, lépcső és kocsivégi kapaszkodó nélkül */
const skin = (p: Vector3, bone: number, mat: string, green: boolean) => mat === 'solid' && bone === BONE.body && green && p.y > 0.6 && p.y < 2.9 && Math.abs(p.x) > 1.2;

describe('MXA a GLB-ben', () => {
  it('szekrény: szélesség, homlok, tetőmagasság', () => {
    const m = box('M0', skin), p = box('P0', skin);
    cm(m.max.x - m.min.x, MXA.width); cm(p.max.x - p.min.x, MXA.width);
    cm(m.min.z, CAB.frontZ); cm(m.min.z, -MXA.carLength / 2);
    for (const n of ['M0', 'P0']) { const t = box(n, (q, bone, mat) => mat === 'solid' && bone === BONE.body && Math.abs(q.x) < 1e-3 && Math.abs(q.z) > 8.3 && Math.abs(q.z) < 8.9 && q.y > 2.9 && q.y < 3.31); cm(t.max.y, MXA.height); }
  });
  it('kocsi és vonat hossza: a szekrényvég + fél kocsihézag a kapcsolási síkig ér', () => {
    const gap = MXA.carLength - 2 * X.end; expect(gap).toBeGreaterThan(0.4); expect(gap).toBeLessThan(1);
    const p = box('P0', skin), m = box('M0', skin); cm(p.max.z - p.min.z + gap, MXA.carLength); cm(m.max.z - m.min.z + gap / 2, MXA.carLength);
    // a teljes szerelvény két homloka közt, a kocsik valódi elhelyezésével
    cm(-2 * m.min.z + 2 * MXA.carLength, MXA.trainLength);
  });
  it('padló, forgócsaptáv, tengelytáv, kerékátmérő', () => {
    const f = raw.meshes.get('M0')!.find((q) => q.material === 'floor')!; cm(f.position[1], MXA.floor);
    cm(X.bogie * 2, MXA.bogieDistance); cm(X.wheelbase, MXA.bogieWheelbase); cm(X.wheelRadius * 2, MXA.wheelDiameter);
    for (const n of ['M0', 'P0']) for (const w of [BONE.wheelA1, BONE.wheelA2, BONE.wheelB1, BONE.wheelB2]) { const t = box(n, (p, bone, mat) => bone === w && mat === 'solid' && Math.abs(Math.abs(p.x) - 0.75) < 0.002); cm(t.max.y - t.min.y, MXA.wheelDiameter); }
  });
  it('ajtók: 2 × 600 mm szabad nyílás kétoldalt, az ajtólap nyitva a falban van', () => {
    expect(X.doorsM.length).toBe(3); expect(X.doorsP.length).toBe(3); expect(X.doorTravel).toBeGreaterThanOrEqual(MXA.doorLeaf);
    const o = box('M0', (p, bone, mat) => mat === 'solid' && bone === BONE.doorR0 && Math.abs(p.z - X.doorsM[1]) < 1); expect(o.max.z - o.min.z).toBeGreaterThan(MXA.doorLeaf); expect(o.max.x).toBeLessThan(MXA.width / 2 + 0.02);
  });
  it('szélvédő a FRONT nyílásában', () => { const g = box('M0', (p, bone, mat) => mat === 'glass' && bone === BONE.cab && p.z < -8.75); expect(g.max.x).toBeLessThanOrEqual(FRONT.screenHalf); expect(g.min.y).toBeGreaterThanOrEqual(FRONT.screenY0 - 0.01); expect(g.max.y).toBeLessThanOrEqual(FRONT.screenY1 + 0.02); });
  it('háromszögkeret kisegységenként', () => {
    const n = (l: '0' | '1' | '2') => ['solid', 'fabric', 'floor', 'decal', 'lamp', 'glass'].reduce((a, m) => a + (unitGeometry(raw, l, m)?.index?.count ?? 0) / 3, 0);
    expect(n('0')).toBeLessThanOrEqual(235e3); /* az újramodellezett utastérrel; 75 m-en túl a 25 ezres változat látszik */ expect(n('1')).toBeLessThanOrEqual(25e3); expect(n('2')).toBeLessThanOrEqual(3e3);
    const g = unitGeometry(raw, '0', 'solid')!, s = g.getAttribute('skinIndex').array; let mx = 0; for (let i = 0; i < s.length; i += 4) mx = Math.max(mx, s[i]); expect(mx).toBeLessThan(BONES * 3);
  });
});

const line = (R: number, cant: number, grade = 0): TrackPath => { const n = 301, x: number[] = [], y: number[] = []; for (let i = 0; i < n; i++) { x.push(R ? R * Math.sin(i / R) : i); y.push(R ? R - R * Math.cos(i / R) : 0); } return new TrackPath({ id: 'out', length: n - 1, step: 1, x, y, h: x.map((_, i) => 100 + i * grade), cant: x.map(() => cant), speed: [[0, 300, 60]], structures: [], stops: [] } as TrackLineData); };
describe('a kocsik a pályán', () => {
  const m = new Matrix4(), v = new Vector3(), at = (q: Matrix4, x: number, y: number, z: number) => v.set(x, y, z).applyMatrix4(q).clone();
  it('a kocsi eleje előre néz, a hátsó M megfordul', () => {
    const p = line(0, 0); // kelet felé
    for (const dir of [1, -1] as const) for (const [i, c] of CONSIST.entries()) { carMatrix(p, 150 - dir * (i + 0.5) * MXA.carLength, dir, c.reversed, m); const f = at(m, 0, 0, -5).sub(at(m, 0, 0, 0)).normalize(); expect(f.x).toBeCloseTo(dir * (c.reversed ? -1 : 1), 6); expect(m.determinant()).toBeCloseTo(1, 6); }
  });
  it('emelkedő és túlemelés iránya', () => {
    const p = line(0, 0.1, 0.03); // jobb sín magasabb
    for (const dir of [1, -1] as const) { carMatrix(p, 100, dir, false, m); expect(at(m, 0, 0, -5).y - at(m, 0, 0, 5).y).toBeGreaterThan(0.29 * dir - (dir < 0 ? 0.02 : 0)); const roll = at(m, MXA.gauge / 2, 0, 0).y - at(m, -MXA.gauge / 2, 0, 0).y; expect(roll).toBeCloseTo(0.1 * dir, 3); }
  });
  it('R = 100 m: a kerekek a pályán maradnak', () => {
    const p = line(100, 0); for (const e of [1, -1]) { chordMatrix(p, 150 + e * MXA.bogieDistance / 2, MXA.bogieWheelbase / 2, 1, m); for (const z of [-1, 1]) { const w = at(m, 0, 0, z); expect(p.project(w.x, -w.z)!.dist).toBeLessThan(0.01); } }
  });
  it('áramszedő: 0 lent, 1 a munkavezetéken, monoton', () => { let last = -1; for (let t = 0; t <= 1.001; t += 0.1) { const y = X.panto.y + pantoPose(X.panto, t).headY + X.panto.headTop; expect(y).toBeGreaterThan(last); last = y; } expect(last).toBeCloseTo(PANTO_WORK_Y, 3); expect(X.panto.y + pantoPose(X.panto, 0).headY).toBeLessThan(3.8); });
  it('pályaszámok kisegységenként', () => { expect(unitNumbers({ units: 1, livery: 'turquoise', numbers: ['911', '912'] }, 0)).toEqual(['911', '', '912']); expect(unitNumbers({ units: 2, livery: 'dark', numbers: ['911', '912', '937', '938'] }, 1)).toEqual(['937', '', '938']); });
});
