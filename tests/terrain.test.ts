// A környezet elfogadási tesztje: semmi sem lóg a vágányra, nincs NaN, a darabhatárokon egyezik a terep.
import { expect, it } from 'vitest';
import { areas, build, terrainLayers } from './lib/terrain.ts';

it('a terephálóban nincs NaN, és a szomszédos darabok közös pereme azonos', () => {
  const edge = new Map<string, number>(); let nan = 0, bad = 0, pairs = 0;
  for (const c of areas) for (const m of build(terrainLayers, c).meshes) {
    if (m.range[0] > 0) continue; const seen = new Map<string, number>();
    for (let i = 0; i < m.position.length; i += 3) { const x = m.position[i] + c.ox, y = c.oy - m.position[i + 2], h = m.position[i + 1] + c.oh; if (!Number.isFinite(x + y + h)) { nan++; continue; } if (Math.abs(x - c.x0!) < 1e-3 || Math.abs(x - c.x0! - c.size!) < 1e-3 || Math.abs(y - c.y0!) < 1e-3 || Math.abs(y - c.y0! - c.size!) < 1e-3) { const k = `${x.toFixed(2)}|${y.toFixed(2)}`; seen.set(k, Math.max(seen.get(k) ?? -1e9, h)); } }
    for (const [k, h] of seen) { const o = edge.get(k); if (o === undefined) edge.set(k, h); else { pairs++; if (Math.abs(o - h) > 0.01) bad++; } }
  }
  expect(nan).toBe(0); expect(pairs).toBeGreaterThan(1000); expect(bad).toBe(0);
}, 120000);
