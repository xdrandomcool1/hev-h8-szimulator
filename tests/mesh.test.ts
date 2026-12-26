import { describe, expect, it } from 'vitest';
import { MeshBuilder, type V2, type V3 } from '../src/core/mesh.ts';

/** A háromszögek bejárása és a csúcsnormálisok egyezzenek, zárt test térfogata legyen pozitív (kifelé néző lapok). */
function check(f: (b: MeshBuilder) => void): { volume: number; bad: number } {
  const b = new MeshBuilder(); f(b); const m = b.build().meshes[0]; let volume = 0, bad = 0;
  const P = (i: number): V3 => [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]];
  for (let k = 0; k < m.index.length; k += 3) {
    const [a, c, d] = [P(m.index[k]), P(m.index[k + 1]), P(m.index[k + 2])];
    const u = c.map((v, i) => v - a[i]), w = d.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    volume += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6;
    const i = m.index[k] * 3; if (n[0] * m.normal[i] + n[1] * m.normal[i + 1] + n[2] * m.normal[i + 2] < -1e-6) bad++;
  }
  return { volume, bad };
}
describe('MeshBuilder lapjai kifelé néznek', () => {
  const sq: V2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  it('box', () => { const r = check((b) => b.box(3, 0, 0, 2, 3, 4)); expect(r.bad).toBe(0); expect(r.volume).toBeCloseTo(24, 3); });
  it('cyl', () => { const r = check((b) => b.cyl([0, 0, 0], [2, 1, 3], 1, 1, 64)); expect(r.bad).toBe(0); expect(r.volume).toBeCloseTo(Math.PI * Math.sqrt(14), 1); });
  it('sweep egyenes és tört úton', () => { for (const p of [[[0, 0, 0], [0, 0, -5]], [[0, 0, 0], [5, 0, 0], [5, 0, -5]], [[0, 0, 0], [0, 4, 0]]] as V3[][]) { const r = check((b) => b.sweep(sq, p)); expect(r.bad).toBe(0); expect(r.volume).toBeGreaterThan(1); } });
  it('tube', () => { const r = check((b) => b.tube([[0, 0, 0], [0, 1, 0], [1, 2, 0]], 0.1)); expect(r.bad).toBe(0); expect(r.volume).toBeGreaterThan(0.05); });
  it('prism mindkét körüljárással, lyukkal', () => {
    for (const ring of [sq, sq.slice().reverse()]) { const r = check((b) => b.prism(ring, 0, 2, { bottom: 'default' })); expect(r.bad).toBe(0); expect(r.volume).toBeCloseTo(8, 3); }
    const r = check((b) => b.prism([[-2, -2], [2, -2], [2, 2], [-2, 2]], 0, 1, { bottom: 'default', holes: [sq] })); expect(r.bad).toBe(0); expect(r.volume).toBeCloseTo(12, 3);
  });
  it('lathe', () => { const r = check((b) => b.lathe([[0, 0], [1, 0], [1, 2], [0, 2]], 64)); expect(r.bad).toBe(0); expect(r.volume).toBeCloseTo(2 * Math.PI, 1); });
});
