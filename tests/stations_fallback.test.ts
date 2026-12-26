// A tartalék peron nem fedheti a vágányt: az OSM-peronél ívben húrként kitöltve a sínekre esne (Mogyoród).
import { describe, expect, it } from 'vitest';
import { world } from './world.ts';
import { MeshBuilder } from '../src/core/mesh.ts';
import { SignAtlas } from '../src/core/signs.ts';
import { stationLayers } from '../src/stations/layer.ts';

const w = world();
const line = w.chunks.filter((c) => c.kind === 'line');

describe('tartalék peron', () => {
  it('egyetlen peroncsúcs sincs a fővágány tengelyének 1,45 m-es körzetében', () => {
    let n = 0, hit = 0, worst = 99;
    for (const c of line) {
      const b = new MeshBuilder(), signs = new SignAtlas(2048);
      for (const l of stationLayers) l.build({ chunk: c, world: w, b, signs });
      for (const m of b.build().meshes) {
        if (m.material !== 'concrete') continue;
        for (let i = 0; i < m.position.length; i += 3) {
          const x = m.position[i] + c.ox, y = c.oy - m.position[i + 2]; n++;
          for (const t of [w.track.out, w.track.in]) {
            const p = t.project(x, y, 3); if (!p) continue;
            if (p.dist < worst) worst = p.dist;
            if (p.dist < 1.45) hit++;
          }
        }
      }
    }
    expect(n).toBeGreaterThan(200);
    expect(hit, `legközelebbi csúcs ${worst.toFixed(2)} m`).toBe(0);
  }, 60000);
});
