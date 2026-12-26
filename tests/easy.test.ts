// Aki csak a tanácsadót követi az egyszerű módban, végigér a vonalon. Irányonként külön futtatható: -t kifelé / -t befelé.
import { describe, expect, it } from 'vitest';
import { createSimulation } from '../src/sim/simulation.ts';
import { EasyDriver } from '../src/app/easy.ts';
import { Coach } from '../src/app/coach.ts';
import { net, start, stations, world } from './lib/sim.ts';

export function follow(dir: 'out' | 'in', station: number, count: number) {
  const sim = createSimulation(world, start({ dir, station })), w = { net, stations, dir }, easy = new EasyDriver(), coach = new Coach(), miss: number[] = [], arr: number[] = []; let t = 0, over = 0, react = 0, stuck = 0;
  while (t < count * 420 && arr.length < count) {
    const a = coach.advise(sim, w, easy, 0.05);
    if ((react -= 0.05) <= 0) { // emberi reakcióidő: fél másodpercenként egy mozdulat
      react = 0.5; if (a.doors === 'open' && !easy.doorsWanted) easy.toggleDoors(sim, w); if (a.doors === 'close') easy.doorsWanted = false;
      easy.reversing = !!a.reverse; if (easy.handle !== a.handle) easy.step(Math.sign(a.handle - easy.handle));
    }
    easy.drive(sim, w); sim.step(0.05); t += 0.05; over = Math.max(over, sim.indicators.speedKmh - sim.indicators.speedLimitKmh); stuck = sim.indicators.speedKmh < 0.5 ? stuck + 0.05 : 0; if (stuck > 90) break;
    for (const e of sim.drainEvents()) if (e.type === 'arrive') { arr.push(e.station); miss.push(net.path(dir).data.stops[e.station] - sim.player.s); }
  }
  return { t: t / 60, arr, miss, over, s: sim.player.s, next: sim.nextStation };
}
describe('egyszerű vezetés a tanácsadóval', () => {
  for (const [name, dir] of [['kifelé', 'out'], ['befelé', 'in']] as const) it(`${name}: minden megálló, pontos megállás, korlát`, () => {
    const r = follow(dir, dir === 'out' ? 0 : 19, 19); expect(r.arr, JSON.stringify(r)).toHaveLength(19);
    expect(Math.max(...r.miss.map(Math.abs)), r.miss.map((m) => m.toFixed(1)).join(' ')).toBeLessThan(12); expect(r.over).toBeLessThan(4); expect(r.t).toBeLessThan(56);
  }, 60000);
});
