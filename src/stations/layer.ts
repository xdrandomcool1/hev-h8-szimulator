// A megállókat a hozzájuk tartozó vonaldarab építi fel.
import type { Layer } from '../world/context.ts';
import { STATIONS } from './registry.ts';
import { fallbackStation, stationKm } from './fallback.ts';

export { stationKm } from './fallback.ts';

export const stationLayers: Layer[] = [{
  name: 'stations', kind: 'line',
  build(i) {
    for (const station of i.world.stations) {
      const km = stationKm({ station, world: i.world }), own = Math.min(km, i.world.track.out.length - 1);
      if (own < i.chunk.km0! || own >= i.chunk.km1!) continue;
      const def = STATIONS.find((d) => d.index === station.index), inp = { ...i, station, km };
      if (def) def.build(inp); else fallbackStation(inp);
    }
  },
}];
