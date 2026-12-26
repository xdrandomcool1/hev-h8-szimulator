// A megjelenítő GPU nélkül is ellenőrizhető részei: napállás, légkör, csomagolás, cellánkénti LOD, tárhelyfoglalás.
import { describe, expect, it } from 'vitest';
import { budapestEpoch, computeSky, sunPosition } from '../src/render/atmosphere.ts';
import { CELL_F, gridOf, packChunk, STRIDE } from '../src/render/pack.ts';
import { FreeList } from '../src/render/arena.ts';
import { MeshBuilder } from '../src/core/mesh.ts';
import type { ChunkSpec } from '../src/core/types.ts';

const D = 180 / Math.PI, spec: ChunkSpec = { id: 'a3_2', kind: 'area', ox: 1750, oy: 1250, oh: 130, x0: 1500, y0: 1000, size: 500, radius: 370 };
const noon = (m: number, d: number): number => { let b = -9; for (let h = 10; h < 15; h += 0.02) b = Math.max(b, sunPosition(budapestEpoch(2026, m, d, h * 3600)).elevation); return b * D; };
describe('napállás Budapesten', () => {
  it('a delelési magasság 90° − szélesség ± 23,44° a napfordulókon', () => { expect(noon(6, 21)).toBeCloseTo(90 - 47.55 + 23.44, 0); expect(noon(12, 21)).toBeCloseTo(90 - 47.55 - 23.44, 0); });
  it('nyári időszámítás: júliusban UTC+2, januárban UTC+1', () => { expect(budapestEpoch(2026, 7, 1, 12 * 3600)).toBe(Date.UTC(2026, 6, 1, 10)); expect(budapestEpoch(2026, 1, 15, 12 * 3600)).toBe(Date.UTC(2026, 0, 15, 11)); });
});
describe('légkör', () => {
  it('nappal kék zenit, napnyugtakor vöröses napfény, minden érték véges', () => { const day = computeSky({ sun: 50 / D, haze: 4 }), eve = computeSky({ sun: 3 / D, haze: 4 }); expect(day.skyE[2]).toBeGreaterThan(day.skyE[0]); expect(eve.sunE[0] / eve.sunE[2]).toBeGreaterThan(3 * (day.sunE[0] / day.sunE[2])); for (const r of [day, eve]) expect(r.lut.every((v) => Number.isFinite(v) && v >= 0)).toBe(true); });
});
describe('csomagolás', () => {
  const pack = () => { const b = new MeshBuilder(); for (let i = 0; i < 40; i++) for (const [m, r] of [['kozeli', [0, 200]], ['tavoli', [200, 900]]] as [string, [number, number]][]) b.use(m, r).box(-240 + i * 12, 0, -200 + ((i * 37) % 400), 2, 3, 2); return { src: b.build(), p: packChunk(b.build(), spec, 7) }; };
  it('minden háromszög pontosan egyszer szerepel, a cellák hézag nélkül lefedik az indexet', () => { const { src, p } = pack(); expect(p.index.length).toBe(src.meshes.reduce((a, m) => a + m.index.length, 0)); let at = 0; for (let e = 0; e < p.cellI.length / 2; e++) { expect(p.cellI[e * 2]).toBe(at); at += p.cellI[e * 2 + 1]; } expect(at).toBe(p.index.length); });
  it('a cella doboza tartalmazza minden csúcsát, a darabhely minden csúcsban ott van', () => { const { p } = pack(), F = new Float32Array(p.verts.buffer); for (let e = 0; e < p.cellI.length / 2; e++) for (let k = p.cellI[e * 2]; k < p.cellI[e * 2] + p.cellI[e * 2 + 1]; k++) { const v = p.index[k]; expect(p.verts[v * STRIDE + 15]).toBe(7); for (let d = 0; d < 3; d++) { const c = F[(v * STRIDE) / 4 + d]; expect(c).toBeGreaterThanOrEqual(p.cellF[e * CELL_F + d] - 1e-3); expect(c).toBeLessThanOrEqual(p.cellF[e * CELL_F + 3 + d] + 1e-3); } } });
  it('LOD-pár: a közös határhoz mindkét rész ugyanazt a cellát rendeli', () => { const { p } = pack(), [n, f] = p.parts, rects = (q: typeof n, o: number) => new Set(Array.from({ length: q.cells }, (_, i) => { const c = (q.cell0 + i) * CELL_F + o; return `${p.cellF[c]}|${p.cellF[c + 1]}|${p.cellF[c + 2]}`; })); expect(rects(n, 9)).toEqual(rects(f, 6)); expect(gridOf(200)).toBe(64); });
  it('a NaN csúcs csak a saját háromszögeit viszi el, és hibát jelez', () => { const b = new MeshBuilder(); b.use('x').box(0, 0, 0, 1, 1, 1).box(5, 0, 0, 1, 1, 1); const o = b.build(), e: string[] = []; o.meshes[0].position[0] = NaN; const p = packChunk(o, spec, 1, e); expect(e.length).toBe(1); expect(p.index.length).toBe(o.meshes[0].index.length - 6); });
});
describe('szabadlista', () => {
  it('véletlen foglalás és felszabadítás után nincs átfedés, a végén egyetlen szabad blokk marad', () => { const f = new FreeList(1000), live: [number, number][] = []; let s = 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 2000; i++) { if (r() < 0.55) { const n = 1 + Math.floor(r() * 60), a = f.alloc(n); if (a >= 0) { for (const [b, m] of live) expect(a + n <= b || b + m <= a).toBe(true); live.push([a, n]); } } else if (live.length) { const [a, n] = live.splice(Math.floor(r() * live.length), 1)[0]; f.release(a, n); } } for (const [a, n] of live) f.release(a, n); expect(f.used).toBe(0); expect(f.fragments).toBe(1); });
});
