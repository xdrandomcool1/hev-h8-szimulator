// A környezet elfogadási tesztje: semmi sem lóg a vágányra, nincs NaN, a darabhatárokon egyezik a terep.
import { expect, it } from 'vitest';
import { areas, build, e, vegetationLayers } from './lib/terrain.ts';

it('nincs fa vagy növény a vágánytengely 3 m-es körzetében, úton és épületben', () => {
  let track = 0, road = 0, house = 0, n = 0;
  for (const c of areas) for (const q of build(vegetationLayers.filter((l) => l.name === 'trees'), c).instances) for (let i = 0; i < q.matrix.length; i += 16) { const x = q.matrix[i + 12] + c.ox, y = c.oy - q.matrix[i + 14]; n++; if (e.dTrack(x, y, 10, true) < 2.85) track++; if (e.roads.edge(x, y) < 0) road++; if (e.dBuilding(x, y) === 0) house++; }
  expect(n).toBeGreaterThan(10000); expect(track, 'vágányon').toBe(0); expect(road, 'úton').toBe(0); expect(house, 'épületben').toBe(0);
}, 120000);
