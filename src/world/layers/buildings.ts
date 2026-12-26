// Épületek. Gazdája a terep-munkás. Részletek: env/buildings.ts (tömeg, homlokzat, tető)
import type { Layer } from '../context.ts';
import { OVERRIDDEN_BUILDINGS } from '../../stations/overrides.ts';
import { env } from './env/env.ts';
import { buildings } from './env/buildings.ts';
/** a megállók saját modelljei által kiváltott OSM-épületek (forrás: src/stations/overrides.ts) */
export const SKIP_BUILDINGS: Set<number> = new Set(OVERRIDDEN_BUILDINGS);
export const buildingLayers: Layer[] = [{
  name: 'buildings', kind: 'area',
  build(i) {
    const e = env(i.world);
    // a vágánytengelyhez 3 m-nél közelebb nyúló tetők, őrhelyek a megállókhoz tartoznak
    buildings(i, (b) => { if (SKIP_BUILDINGS.has(b.id)) return true; for (let k = 0; k < b.ring.length; k += 2) if (e.dTrack(b.ring[k], b.ring[k + 1], 10, true) < 3) return true; return false; });
  },
}];
