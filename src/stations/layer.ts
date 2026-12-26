// A megállókat a hozzájuk tartozó vonaldarab építi fel.
import type { Layer } from '../world/context.ts';
import type { V2 } from '../core/mesh.ts';
import type { StationInput } from './types.ts';
import { STATIONS } from './registry.ts';
import { textSign } from '../core/signs.ts';

/** A megálló közepének km-e: a peronsokszögek közepéből, ennek híján a megállópontból. */
export function stationKm(i: Pick<StationInput, 'station' | 'world'>): number {
  const ks = i.station.platforms.filter((p) => p.poly).map((p) => { const q = p.poly!, n = q.length / 2; let x = 0, y = 0; for (let k = 0; k < q.length; k += 2) { x += q[k] / n; y += q[k + 1] / n; } return i.world.track.out.project(x, y, 80)?.s; }).filter((v): v is number => v !== undefined);
  return ks.length ? ks.reduce((a, v) => a + v, 0) / ks.length : i.station.out.s;
}
function fallback({ station, km, world, b, signs, chunk }: StationInput): void {
  for (const p of station.platforms) if (p.poly) { const r: V2[] = []; for (let k = 0; k < p.poly.length; k += 2) r.push([p.poly[k] - chunk.ox, -(p.poly[k + 1] - chunk.oy)]); const h = world.track.out.at(km).h - chunk.oh; if (r.length > 2) b.use('concrete', [0, 1e9], true).prism(r, h - 0.7, h + 0.3); }
  for (const side of [-3.5, 8]) b.with(world.track.out.frame(km, side, 0, chunk.ox, chunk.oy, chunk.oh), () => { b.use('metal').cyl([0, 0, 0], [0, 2.6, 0], 0.04); signs.panel(b, station.name, 0, 2.6, 0.03, 2.6, 0.45, textSign(station.name, { bg: '#1f5fae', fg: '#fff' }), { double: true }); });
}
export const stationLayers: Layer[] = [{
  name: 'stations', kind: 'line',
  build(i) {
    for (const station of i.world.stations) {
      const km = stationKm({ station, world: i.world }), own = Math.min(km, i.world.track.out.length - 1);
      if (own < i.chunk.km0! || own >= i.chunk.km1!) continue;
      const def = STATIONS.find((d) => d.index === station.index), inp = { ...i, station, km };
      if (def) def.build(inp); else fallback(inp);
    }
  },
}];
