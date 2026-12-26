// A környezet elfogadási tesztjeinek közös része; a három teszt külön fájlban van, hogy párhuzamosan fusson.
import { world } from '../world.ts';
import { MeshBuilder } from '../../src/core/mesh.ts';
import { SignAtlas } from '../../src/core/signs.ts';
import type { Layer } from '../../src/world/context.ts';
import { terrainLayers } from '../../src/world/layers/terrain.ts';
import { roadLayers } from '../../src/world/layers/roads.ts';
import { buildingLayers } from '../../src/world/layers/buildings.ts';
import { vegetationLayers } from '../../src/world/layers/vegetation.ts';
import { env } from '../../src/world/layers/env/env.ts';

export const w = world(), areas = w.chunks.filter((c) => c.kind === 'area'), e = env(w);
export const build = (l: Layer[], c: (typeof areas)[0]) => { const b = new MeshBuilder(), signs = new SignAtlas(1024); for (const q of l) if (q.kind === c.kind) q.build({ chunk: c, world: w, b, signs }); return b.build(); };
/** sínkorona a ponthoz legközelebbi fővágányon, ha a tengely 3 m-en belül van */
export const crown = (x: number, y: number): number | null => { let r: number | null = null, m = 3; for (const t of [w.track.out, w.track.in]) { const p = t.project(x, y, 3); if (p && p.dist < m && p.s > 0.5 && p.s < t.length - 0.5) { m = p.dist; r = t.at(p.s).h; } } return r; };

export { terrainLayers, vegetationLayers, buildingLayers };
