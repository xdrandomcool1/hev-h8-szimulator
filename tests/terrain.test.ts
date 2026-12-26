// A környezet elfogadási tesztje: semmi sem lóg a vágányra, nincs NaN, a darabhatárokon egyezik a terep.
import { describe, expect, it } from 'vitest';
import { world } from './world.ts';
import { MeshBuilder } from '../src/core/mesh.ts';
import { SignAtlas } from '../src/core/signs.ts';
import type { Layer } from '../src/world/context.ts';
import { terrainLayers } from '../src/world/layers/terrain.ts';
import { roadLayers } from '../src/world/layers/roads.ts';
import { buildingLayers } from '../src/world/layers/buildings.ts';
import { vegetationLayers } from '../src/world/layers/vegetation.ts';
import { env } from '../src/world/layers/env/env.ts';

const w = world(), areas = w.chunks.filter((c) => c.kind === 'area'), e = env(w);
const build = (l: Layer[], c: (typeof areas)[0]) => { const b = new MeshBuilder(), signs = new SignAtlas(1024); for (const q of l) if (q.kind === c.kind) q.build({ chunk: c, world: w, b, signs }); return b.build(); };
/** sínkorona a ponthoz legközelebbi fővágányon, ha a tengely 3 m-en belül van */
const crown = (x: number, y: number): number | null => { let r: number | null = null, m = 3; for (const t of [w.track.out, w.track.in]) { const p = t.project(x, y, 3); if (p && p.dist < m && p.s > 0.5 && p.s < t.length - 0.5) { m = p.dist; r = t.at(p.s).h; } } return r; };

describe('környezet', () => {
  it('a terephálóban nincs NaN, és a szomszédos darabok közös pereme azonos', () => {
    const edge = new Map<string, number>(); let nan = 0, bad = 0, pairs = 0;
    for (const c of areas) for (const m of build(terrainLayers, c).meshes) {
      if (m.range[0] > 0) continue; const seen = new Map<string, number>();
      for (let i = 0; i < m.position.length; i += 3) { const x = m.position[i] + c.ox, y = c.oy - m.position[i + 2], h = m.position[i + 1] + c.oh; if (!Number.isFinite(x + y + h)) { nan++; continue; } if (Math.abs(x - c.x0!) < 1e-3 || Math.abs(x - c.x0! - c.size!) < 1e-3 || Math.abs(y - c.y0!) < 1e-3 || Math.abs(y - c.y0! - c.size!) < 1e-3) { const k = `${x.toFixed(2)}|${y.toFixed(2)}`; seen.set(k, Math.max(seen.get(k) ?? -1e9, h)); } }
      for (const [k, h] of seen) { const o = edge.get(k); if (o === undefined) edge.set(k, h); else { pairs++; if (Math.abs(o - h) > 0.01) bad++; } }
    }
    expect(nan).toBe(0); expect(pairs).toBeGreaterThan(1000); expect(bad).toBe(0);
  }, 120000);
  it('nincs fa vagy növény a vágánytengely 3 m-es körzetében, úton és épületben', () => {
    let track = 0, road = 0, house = 0, n = 0;
    for (const c of areas) for (const q of build(vegetationLayers.filter((l) => l.name === 'trees'), c).instances) for (let i = 0; i < q.matrix.length; i += 16) { const x = q.matrix[i + 12] + c.ox, y = c.oy - q.matrix[i + 14]; n++; if (e.dTrack(x, y, 10, true) < 2.85) track++; if (e.roads.edge(x, y) < 0) road++; if (e.dBuilding(x, y) === 0) house++; }
    expect(n).toBeGreaterThan(10000); expect(track, 'vágányon').toBe(0); expect(road, 'úton').toBe(0); expect(house, 'épületben').toBe(0);
  }, 120000);
  it('nincs épületcsúcs a vágánytengely 3 m-es körzetében a sínkorona felett', () => {
    const bad: string[] = []; for (const c of areas) for (const m of build(buildingLayers, c).meshes) for (let i = 0; i < m.position.length; i += 3) { const x = m.position[i] + c.ox, y = c.oy - m.position[i + 2], h = crown(x, y); if (h !== null && m.position[i + 1] + c.oh > h) bad.push(`${c.id} ${x.toFixed(0)},${y.toFixed(0)}`); }
    expect([...new Set(bad)]).toEqual([]);
  }, 120000);
});
