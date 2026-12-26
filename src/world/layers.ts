// A világ rétegeinek listája. Új réteg: egy sor. Egy hibás réteg nem állítja meg a többit.
import type { ChunkOutput, ChunkSpec } from '../core/types.ts';
import { MeshBuilder } from '../core/mesh.ts';
import { SignAtlas } from '../core/signs.ts';
import type { Layer, WorldContext } from './context.ts';
import { trackLayers } from './layers/track.ts';
import { terrainLayers } from './layers/terrain.ts';
import { buildingLayers } from './layers/buildings.ts';
import { roadLayers } from './layers/roads.ts';
import { vegetationLayers } from './layers/vegetation.ts';
import { stationLayers } from '../stations/layer.ts';

export const LAYERS: Layer[] = [...terrainLayers, ...trackLayers, ...roadLayers, ...buildingLayers, ...vegetationLayers, ...stationLayers];

export function buildChunk(world: WorldContext, chunk: ChunkSpec, only?: string[]): { out: ChunkOutput; ms: Record<string, number>; errors: string[] } {
  const b = new MeshBuilder(), signs = new SignAtlas(chunk.kind === 'line' ? 2048 : 1024), ms: Record<string, number> = {}, errors: string[] = [];
  for (const l of LAYERS) {
    if (l.kind !== chunk.kind || (only && !only.includes(l.name))) continue;
    const t = performance.now();
    try { b.color(1).use('default', [0, 1e9], true); l.build({ chunk, world, b, signs }); } catch (e) { errors.push(`${chunk.id}/${l.name}: ${(e as Error).stack ?? e}`); }
    ms[l.name] = Math.round(performance.now() - t);
  }
  const g = b.build();
  return { out: { ...g, atlas: signs.bitmap() }, ms, errors };
}
