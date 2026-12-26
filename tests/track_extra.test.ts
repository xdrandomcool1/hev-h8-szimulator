// A pályaréteg saját tesztjei: bővített adatok, darabok épsége, oszlopok űrszelvénye.
import { describe, expect, it } from 'vitest';
import { world } from './world.ts';
import { trackLayers } from '../src/world/layers/track.ts';
import { planOf } from '../src/world/layers/track_plan.ts';
import { MeshBuilder } from '../src/core/mesh.ts';
import { SignAtlas } from '../src/core/signs.ts';

const w = world();
describe('pályaréteg', () => {
  it('minden kitérő gyerekvágánya pontosan a szülőn kezdődik, azonos magasságban', () => {
    for (const t of w.track.turnouts) { if (t.child === 'in') continue; const c = w.track.chains[t.child].path, e = c.at(t.atStart ? 0 : c.length), p = typeof t.parent === 'number' ? w.track.chains[t.parent].path : w.track.path(t.parent), q = p.project(e.x, e.y, 5)!; expect(q.dist, `kitérő ${t.node}`).toBeLessThan(0.02); expect(Math.abs(p.at(q.s).h - e.h), `kitérő ${t.node} magasság`).toBeLessThan(0.03); }
  });
  it('a darabok épek: nincs NaN, a lapok bejárása egyezik a normálissal, < 400 ms', () => {
    planOf(w); const bad: Record<string, number> = {};
    for (const id of ['l0', 'l2', 'l11', 'l12', 'l17', 'l18', 'l27', 'l33', 'l40', 'l48', 'l49']) {
      const chunk = w.chunks.find((c) => c.id === id)!, run = () => { const b = new MeshBuilder(), t = performance.now(); for (const l of trackLayers) l.build({ chunk, world: w, b, signs: new SignAtlas(2048) }); return { g: b.build(), ms: performance.now() - t }; }, first = run(), { g } = first; expect(Math.min(first.ms, run().ms), id).toBeLessThan(400); // a jobbik futás: a gépen más is dolgozik
      for (const m of g.meshes) { const P = m.position, N = m.normal; expect(P.every(Number.isFinite), `${id} ${m.material}`).toBe(true); for (let k = 0; k < m.index.length; k += 3) { const [a, c, d] = [m.index[k] * 3, m.index[k + 1] * 3, m.index[k + 2] * 3], u = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], v = [P[d] - P[a], P[d + 1] - P[a + 1], P[d + 2] - P[a + 2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(n[0], n[1], n[2]); if (L < 1e-5) continue; if ((n[0] * N[a] + n[1] * N[a + 1] + n[2] * N[a + 2]) / L < -0.05) { const q = `${id} ${m.material}@${m.range}`; bad[q] = (bad[q] ?? 0) + 1; } } }
    }
    // a kitérő csúcsánál nulla szélességre futó ágyazatnál 1-2 elfajuló lap megengedett
    expect(Object.entries(bad).filter(([k, n]) => !(k.includes('ballast') && n <= 2))).toEqual([]);
  });
  it('az ágyazat, az átjáróburkolat felfelé néz', () => {
    for (const id of ['l1', 'l13', 'l23']) { const chunk = w.chunks.find((c) => c.id === id)!, b = new MeshBuilder(); for (const l of trackLayers) l.build({ chunk, world: w, b, signs: new SignAtlas(2048) }); for (const m of b.build().meshes) if (m.material === 'trk_ballast') { let up = 0; for (let k = 1; k < m.normal.length; k += 3) if (m.normal[k] > 0) up++; expect(up / (m.normal.length / 3), id).toBeGreaterThan(0.99); } }
  });
  it('felsővezeték-oszlop nincs az űrszelvényben', () => {
    const P = planOf(w); let n = 0; const close: string[] = []; for (const s of P.supports) for (const m of s.masts) { const p = P.lines[s.line].path.at(s.s), x = p.x + Math.sin(p.heading) * m, y = p.y - Math.cos(p.heading) * m; n++; const d = Math.min(9, ...P.near(x, y, 5).map((q) => q.dist)); if (d < 1.6) close.push(`${s.type} ${s.km.toFixed(0)}: ${d.toFixed(2)}`); } expect(n).toBeGreaterThan(400); expect(close).toEqual([]);
  });
});
