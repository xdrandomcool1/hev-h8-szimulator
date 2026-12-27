// A pályaréteg saját tesztjei: bővített adatok, darabok épsége, oszlopok űrszelvénye.
import { describe, expect, it } from 'vitest';
import { world } from './world.ts';
import { trackLayers } from '../src/world/layers/track.ts';
import { CROSS_REACH, clusterCrossings, crossHalf, planOf } from '../src/world/layers/track_plan.ts';
import { MeshBuilder } from '../src/core/mesh.ts';
import { SignAtlas } from '../src/core/signs.ts';
import { env } from '../src/world/layers/env/env.ts';

const w = world(); env(w); // a közös környezet egyszer, a mért darabépítésen kívül készül el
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
  }, 20000);
  it('az ágyazat, az átjáróburkolat felfelé néz', () => {
    for (const id of ['l1', 'l13', 'l23']) { const chunk = w.chunks.find((c) => c.id === id)!, b = new MeshBuilder(); for (const l of trackLayers) l.build({ chunk, world: w, b, signs: new SignAtlas(2048) }); for (const m of b.build().meshes) if (m.material === 'trk_ballast') { let up = 0; for (let k = 1; k < m.normal.length; k += 3) if (m.normal[k] > 0) up++; expect(up / (m.normal.length / 3), id).toBeGreaterThan(0.99); } }
  });
  it('felsővezeték-oszlop nincs az űrszelvényben', () => {
    const P = planOf(w); let n = 0; const close: string[] = []; for (const s of P.supports) for (const m of s.masts) { const p = P.lines[s.line].path.at(s.s), x = p.x + Math.sin(p.heading) * m, y = p.y - Math.cos(p.heading) * m; n++; const d = Math.min(9, ...P.near(x, y, 5).map((q) => q.dist)); if (d < 1.6) close.push(`${s.type} ${s.km.toFixed(0)}: ${d.toFixed(2)}`); } expect(n).toBeGreaterThan(400); expect(close).toEqual([]);
  });
  it('villamosított vágány szabad végén van horgony, a munkavezeték magassága contactHeight', () => {
    const P = planOf(w), net = w.track, miss: string[] = [];
    for (const L of P.lines) {
      if (!L.wired) continue; const l = P.attach.get(L.i) ?? [], shed = L.data?.shed ?? [];
      const nearShed = (s: number) => shed.some(([a, b]) => s > a - 2 && s < b + 2);
      const mastNear = (s: number) => l.some((e) => Math.abs(e.s - s) < 6 && (P.supports[e.sup]?.masts.length ?? 0) > 0) || P.supports.some((q) => q.line === L.i && Math.abs(q.s - s) < 6 && q.masts.length);
      if (!nearShed(L.s0 + 1.3) && !l.some((e) => e.s - L.s0 < 5)) miss.push(`fej ${L.i}`);
      if (!nearShed(L.s1 - 1.3) && !l.some((e) => L.s1 - e.s < 5)) miss.push(`vég ${L.i} ${L.s1.toFixed(0)}`);
      if (!nearShed(L.s0 + 1.3) && !mastNear(L.s0 + 1.3)) miss.push(`horgonyfej ${L.i}`);
      if (!nearShed(L.s1 - 1.3) && !mastNear(L.s1 - 1.3)) miss.push(`horgonyvég ${L.i} ${L.s1.toFixed(0)}`);
    }
    expect(miss).toEqual([]);
    expect(net.contactHeight(900)).toBeCloseTo(5.65, 5);
    expect(net.contactHeight(1172)).toBeGreaterThan(5.8);
    expect(net.contactHeight(1481)).toBeLessThan(5.3);
  });
  it('mellékvágány átjárójánál a burkolat a vágányra vetül, a gödöllői csonka a fővágányon fekszik', () => {
    const P = planOf(w), ostor = w.track.crossings.filter((c) => c.kind === 'road' && Math.abs(c.km - 6559) < 3);
    const hit = ostor.flatMap((c) => P.near(c.x, c.y, 8)).find((h) => h.line.kind === 'hev' && h.dist < 1.2);
    expect(hit, 'Ostoros mellékvágány').toBeTruthy();
    const bak = P.lines.find((L) => L.data?.disused && L.path.length < 40 && L.path.project(16592.1, 9989.1, 2));
    expect(bak, 'gödöllői csonka').toBeTruthy();
    const p = bak!.path.at(bak!.path.length - 1), d = Math.min(w.track.out.project(p.x, p.y, 3)?.dist ?? 9, w.track.in.project(p.x, p.y, 3)?.dist ?? 9);
    expect(d).toBeLessThan(0.55);
  });
  it('az átjáró félhossza fedi az útszélességet, a Rákos-patak névvel szerepel', () => {
    const c = w.track.crossings.find((q) => q.kind === 'road' && Math.abs(q.km - 2711) < 3)!;
    expect(crossHalf(c, w.track.out.at(c.km).heading)).toBeGreaterThan((c.roadWidth ?? 4) / 2);
    expect(w.track.unders.some((u) => /Rákos-patak/.test(u.name ?? ''))).toBe(true);
    expect(w.track.out.data.structures.some((s) => s.kind === 'bridge' && s.s0 < 5900 && s.s1 > 5890)).toBe(true);
  });
  it('egy útátjáró vágányonkénti OSM-csomópontjai egy telephelyre esnek, Cinkotán a szélső vágány is burkolt', () => {
    const sites = clusterCrossings(w.track.crossings.filter((c) => c.kind === 'road'));
    const ostor = sites.find((s) => Math.abs(s.km - 6559) < 2);
    expect(ostor?.members.length).toBeGreaterThanOrEqual(3);
    expect(sites.find((s) => Math.abs(s.km - 13314) < 2)?.members.length).toBeGreaterThanOrEqual(2);
    const P = planOf(w), reach = ostor!.members.flatMap((m) => P.near(m.x, m.y, CROSS_REACH));
    expect(reach.some((h) => h.line.kind === 'hev' && h.dist < 1.2)).toBe(true);
    const L = P.lines.find((q) => q.key === 26)!;
    expect(P.supports.some((s) => s.line === L.i && Math.abs(s.s - (L.s1 - 1.3)) < 6 && s.masts.length)).toBe(true);
  });
});
