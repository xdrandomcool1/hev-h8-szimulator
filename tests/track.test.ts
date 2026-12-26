// ELFOGADÁSI TESZT (PROMPT „Kész, ha” 1. pont + ismert csapdák). A határokat nem szabad lazítani.
import { describe, expect, it } from 'vitest';
import { ref, world } from './world.ts';
import type { TrackPath } from '../src/core/track.ts';

const C = ref('track_centerlines.json'), S = ref('stations.json').stations, w = world();
const segDist = (px: number, py: number, a: number[], b: number[]) => { const dx = b[2] - a[2], dy = b[3] - a[3], t = Math.max(0, Math.min(1, ((px - a[2]) * dx + (py - a[3]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - a[2] - dx * t, py - a[3] - dy * t); };
for (const [name, key, path, sk] of [['kifelé', 'outbound_ors_to_godollo', w.track.out, 'outbound'], ['befelé', 'inbound_godollo_to_ors', w.track.in, 'inbound']] as [string, string, TrackPath, string][]) {
  const P: number[][] = C[key].points;
  describe(`${name} vágány`, () => {
    it('a pálya minden pontja 0,5 m-en belül van az OSM-tengelyhez', () => { let m = 0, at = 0, k = 0; for (let s = 0; s <= path.length; s += 0.5) { const p = path.at(s); while (k < P.length - 2 && P[k + 1][1] < s - 25) k++; let d = 1e9; for (let j = Math.max(0, k - 2); j < Math.min(P.length - 1, k + 40) && P[j][1] < s + 60; j++) d = Math.min(d, segDist(p.x, p.y, P[j], P[j + 1])); if (d > m) { m = d; at = s; } } expect(m, `legnagyobb eltérés s=${at}`).toBeLessThanOrEqual(0.5); });
    it('minden OSM-pont 0,5 m-en belül van a pályához', () => { let m = 0, at = 0; for (const q of P) { const d = path.project(q[2], q[3])!.dist; if (d > m) { m = d; at = q[1]; } } expect(m, `s=${at}`).toBeLessThanOrEqual(0.5); });
    it('hossza 24 700 ± 50 m, és az s valódi ívhossz', () => { expect(Math.abs(path.length - 24700)).toBeLessThanOrEqual(50); let L = 0; for (let i = 1; i < path.data.x.length; i++) L += Math.hypot(path.data.x[i] - path.data.x[i - 1], path.data.y[i] - path.data.y[i - 1]); expect(Math.abs(L - path.length)).toBeLessThan(1); });
    it('a megállók s értéke ± 2 m', () => { for (const st of S) { const want = st[sk].s_m; expect(Math.abs(path.data.stops[st.index] - want), st.name).toBeLessThanOrEqual(2); const pr = path.project(st[sk].x, st[sk].y)!; expect(Math.abs(pr.s - want), st.name + ' vetület').toBeLessThanOrEqual(2); } });
    it('az emelkedő sehol nem több 35 ‰-nél', () => { let m = 0, at = 0; for (let s = 0; s < path.length; s += 1) { const g = Math.abs(path.at(s).grade); if (g > m) { m = g; at = s; } } expect(m, `s=${at}`).toBeLessThanOrEqual(0.035); });
    it('nincs törés: az irány méterenként legfeljebb 1/80 rad, a görbület folytonos', () => { let m = 0, at = 0, j = 0, ja = 0; for (let s = 3; s < path.length - 3; s += 1) { const d = Math.abs(Math.atan2(Math.sin(path.at(s + 1).heading - path.at(s).heading), Math.cos(path.at(s + 1).heading - path.at(s).heading))); if (d > m) { m = d; at = s; } } expect(m, `irány s=${at}`).toBeLessThanOrEqual(1 / 80); for (let s = 20; s < path.length - 20; s += 2) { const d = Math.abs(path.curvature(s + 4, 5) - path.curvature(s - 4, 5)); if (d > j) { j = d; ja = s; } } expect(j, `görbületugrás s=${ja}`).toBeLessThanOrEqual(0.004); });
    it('a függőleges ív is sima (lekerekítési sugár ≥ 700 m)', () => { let m = 0, at = 0; for (let s = 10; s < path.length - 10; s += 1) { const c = Math.abs(path.at(s + 5).grade - path.at(s - 5).grade) / 10; if (c > m) { m = c; at = s; } } expect(1 / m, `s=${at}`).toBeGreaterThanOrEqual(700); });
    it('a sebességek lefedik a teljes hosszt', () => { const g = path.data.speed; expect(g[0][0]).toBe(0); expect(g[g.length - 1][1]).toBeCloseTo(path.length, 0); for (let i = 1; i < g.length; i++) expect(g[i][0]).toBeCloseTo(g[i - 1][1], 3); });
  });
}
describe('hálózat', () => {
  it('a két vágány egymás mellett van, és közel azonos magasságban', () => { for (let s = 500; s < 24000; s += 25) { const p = w.track.out.at(s), q = w.track.in.project(p.x, p.y, 40); if (!q) continue; const r = w.track.in.at(q.s); if (q.dist < 6) expect(Math.abs(r.h - p.h), `km ${s}`).toBeLessThanOrEqual(0.3); } });
  it('a terep a vágányok alatt a síntő alatt marad', () => { for (const t of [w.track.out, w.track.in]) for (let s = 0; s < t.length; s += 5) { const p = t.at(s); expect(w.ground.heightAt(p.x, p.y), `${t.id} ${s}`).toBeLessThan(p.h - 0.25); } });
  it('bal oldali közlekedés: a befelé vágány a kifelé vágánytól jobbra van', () => { let ok = 0, n = 0; for (let s = 600; s < 24000; s += 50) { const p = w.track.in.at(w.track.fromKm('in', s)), q = w.track.out.project(p.x, p.y, 40); if (q) { n++; if (q.d > 0) ok++; } } expect(ok / n).toBeGreaterThan(0.99); });
});
