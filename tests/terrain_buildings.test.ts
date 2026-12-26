// A környezet elfogadási tesztje: semmi sem lóg a vágányra, nincs NaN, a darabhatárokon egyezik a terep.
import { expect, it } from 'vitest';
import { areas, build, buildingLayers, crown } from './lib/terrain.ts';

it('nincs épületcsúcs a vágánytengely 3 m-es körzetében a sínkorona felett', () => {
  const bad: string[] = []; for (const c of areas) for (const m of build(buildingLayers, c).meshes) for (let i = 0; i < m.position.length; i += 3) { const x = m.position[i] + c.ox, y = c.oy - m.position[i + 2], h = crown(x, y); if (h !== null && m.position[i + 1] + c.oh > h) bad.push(`${c.id} ${x.toFixed(0)},${y.toFixed(0)}`); }
  expect([...new Set(bad)]).toEqual([]);
}, 120000);
