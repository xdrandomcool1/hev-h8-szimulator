// Fényjelzők: foglalt szakasz előtt vörös, a játékos saját jelzője szabad, ha nincs előtte vonat.
import { expect, it } from 'vitest';
import { aspectOf, nextSignal, type SignalSpot } from '../src/sim/signals.ts';
import { createSimulation } from '../src/sim/simulation.ts';
import { net, start, world } from './lib/sim.ts';
const S = (s: number): SignalSpot => ({ ref: 'x', line: 'out', s, dir: 1, x: 0, y: 0, h: 0, heading: 0, red: false });
it('vörös, sárga, zöld a vonat helye szerint', () => {
  const me = createSimulation(world, start()).player, all = [S(1000), S(1800), S(5000)], at = (s: number) => [{ ...me, track: 'out' as const, s }];
  expect(aspectOf(all[0], all, at(1300))).toBe('red'); expect(aspectOf(all[0], all, at(2300))).toBe('yellow'); expect(aspectOf(all[0], all, at(900))).toBe('green'); expect(aspectOf(all[0], all, at(4000))).toBe('green');
  expect(aspectOf({ ...S(10), line: '3' }, all, [])).toBe('red'); expect(nextSignal(all, { ...me, s: 1200 }, net)!.spot.s).toBe(1800);
});
