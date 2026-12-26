import fs from 'node:fs';
import { Ray, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { type CabAssets, type CabJson } from '../src/cab/assets.ts';
import { CabView } from '../src/cab/cab.ts';
import { CONTROLS, Controls, type Indicators, type LampId } from '../src/sim/contract.ts';
import { CAB, FRONT, MXA } from '../src/vehicle/dims.ts';

const json = JSON.parse(fs.readFileSync('public/models/cab.json', 'utf8')) as CabJson, raw = fs.readFileSync('public/models/cab.bin');
const bin = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer, assets: CabAssets = { json, bin, tex: null };
const LAMPS: LampId[] = ['ajto_nyitva_bal', 'ajto_nyitva_jobb', 'ajto_zarva', 'legfek', 'rogzitofek', 'villamosfek', 'tulaaram', 'nincs_feszultseg', 'kompresszor', 'perdules', 'fordulatszam', 'fenyszoro'];
const ind = (o: Partial<Indicators> = {}): Indicators => ({ speedKmh: 0, speedLimitKmh: 60, motorCurrent: 0, brakeCurrent: 0, lineVoltage: 0, mainReservoir: 0, brakePipe: 0, brakeCylinder: 0, notch: 0, mode: '0', odometerM: 0, clock: '', lamps: Object.fromEntries(LAMPS.map((l) => [l, false])) as Record<LampId, boolean>, display: '', nextStop: '', ...o });
const pos = (n: keyof CabJson['meshes']): Float32Array => new Float32Array(bin, json.meshes[n].pos[0], json.meshes[n].pos[1]);
let controls: Controls, cab: CabView;
beforeEach(() => { controls = new Controls(); cab = new CabView(controls, assets); });

describe('fülke', () => {
  it('minden kezelőszervhez van csomópont, állásonkénti értékkel', () => {
    for (const c of CONTROLS) { const b = json.bones.find((q) => q.name === `ctl_${c.id}`); expect(b, c.id).toBeDefined(); expect(b!.vals!.length, c.id).toBe(c.positions.length); expect(new Set(b!.vals).size, c.id).toBe(c.positions.length); expect(cab.node(`ctl_${c.id}`)).not.toBeNull(); }
  });
  it('minden lámpaazonosítóhoz van saját lámpa, és az állapotát követi', () => {
    expect(new Set(LAMPS.map((l) => json.meta.lamps[l])).size).toBe(LAMPS.length); expect(json.meta.lamps).not.toHaveProperty('undefined');
    const m = new Uint8Array(bin, json.meshes.fix.mat[0], json.meshes.fix.mat[1]), used = new Set<number>(); for (let i = 0; i < m.length; i += 4) if (m[i + 3] === 3) used.add(m[i + 2]);
    const i = ind(); i.lamps.legfek = true; for (let k = 0; k < 30; k++) cab.update(i, 0.05); for (const l of LAMPS) { expect(used.has(json.meta.lamps[l]), l).toBe(true); expect(cab.lampLevelOf(l), l).toBeCloseTo(l === 'legfek' ? 1 : 0, 2); }
  });
  it('a szélvédő üvege 1 cm-en belül egyezik a közös FRONT-mérettel és a homlok dőlésével', () => {
    const p = pos('uveg').slice(0, 36), x = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => p[i * 3]), y = x.map((_, i) => p[i * 3 + 1]);
    expect(Math.abs(Math.min(...x) + FRONT.screenHalf)).toBeLessThan(0.01); expect(Math.abs(Math.max(...x) - FRONT.screenHalf)).toBeLessThan(0.01); expect(Math.abs(Math.min(...y) - FRONT.screenY0)).toBeLessThan(0.01); expect(Math.abs(Math.max(...y) - FRONT.screenY1)).toBeLessThan(0.01);
    expect([...new Set(x.map((v) => Math.round(Math.abs(v) * 1000)))].sort((a, b) => a - b)).toEqual([FRONT.pillarX * 1000, FRONT.screenHalf * 1000]);
    for (let i = 0; i < 12; i++) { const d = p[i * 3 + 2] - (CAB.frontZ + FRONT.rake * (p[i * 3 + 1] - FRONT.rakeY0)); expect(d).toBeGreaterThan(0); expect(d).toBeLessThan(0.045); }
  });
  it('a fülke a kocsiszekrényen belül marad (a külső tükrök kivételével)', () => {
    const p = pos('fix'); for (let i = 0; i < p.length; i += 3) { if (Math.abs(p[i]) > MXA.width / 2 + 0.001) { expect(Math.abs(p[i])).toBeLessThan(1.6); expect(p[i + 1]).toBeGreaterThan(2.05); expect(p[i + 2]).toBeLessThan(-8.4); continue; } expect(p[i + 1]).toBeGreaterThan(MXA.floor - 0.001); expect(p[i + 1]).toBeLessThan(FRONT.roofY); expect(p[i + 2]).toBeGreaterThanOrEqual(CAB.frontZ - 0.001); expect(p[i + 2]).toBeLessThanOrEqual(CAB.rearZ + 0.001); }
  });
  it('a kar elmozdul az új állásba, a műszer a mért értékre áll', () => {
    const n = cab.node('ctl_knorr')!, a = n.matrix.clone(); controls.set('knorr', 12); for (let k = 0; k < 60; k++) cab.update(ind({ lineVoltage: 750, brakePipe: 5 }), 0.05);
    expect(n.matrix.equals(a)).toBe(false); expect(cab.gauge('n_fesz')).toBeCloseTo(0.5, 2); expect(cab.gauge('n_fovez')).toBeCloseTo(0.51, 2);
  });
  it('a pick a kezelőszervet találja el, mellé kattintva semmit', () => {
    cab.root.updateMatrixWorld(true); for (const id of ['menetgomb', 'kurt', 'knorr', 'villamosfek', 'ajto_bal'] as const) { const h = json.bones.find((b) => b.name === `ctl_${id}`)!, T = (id === 'villamosfek' ? new Vector3(0.165, 0.103, 0) /* az ívelt nyél közepe; a befoglaló közepe üres */ : new Vector3().fromArray(h.box[0]).add(new Vector3().fromArray(h.box[1])).multiplyScalar(0.5)).applyMatrix4(cab.node(`ctl_${id}`)!.matrixWorld); expect(cab.pick(new Ray(cab.eye.clone(), T.sub(cab.eye).normalize()))?.id, id).toBe(id); }
    expect(cab.pick(new Ray(cab.eye.clone(), new Vector3(0, 1, 0)))).toBeNull();
  });
  it('kattintás, húzás, rugós visszatérés', () => {
    cab.click('kurt'); expect(controls.get('kurt')).toBe(1); cab.release(); expect(controls.get('kurt')).toBe(0); const f = controls.get('fulkefeny'); cab.click('fulkefeny'); expect(controls.get('fulkefeny')).toBe(1 - f);
    controls.set('villamosfek', 0); cab.drag('villamosfek', 0, 60); expect(controls.get('villamosfek')).toBe(2); cab.drag('villamosfek', 0, -60); expect(controls.get('villamosfek')).toBe(0);
  });
  it('a háromszögkeret 180 ezer alatt van', () => { expect(Object.values(json.meshes).reduce((s, m) => s + m.tris, 0)).toBeLessThan(180000); });
});
