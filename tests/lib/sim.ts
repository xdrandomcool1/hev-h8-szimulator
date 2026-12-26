// Közös szimulációs tesztkészlet (Node, three nélkül). Adat: public/data.
import fs from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';
import { TrackNetwork } from '../../src/core/track.ts';
import type { StationData, TrackFile } from '../../src/core/types.ts';
import { createSimulation, type SimWorld } from '../../src/sim/simulation.ts';
import type { StartOptions } from '../../src/sim/contract.ts';

const D = path.resolve(import.meta.dirname, '../../public/data');
const json = (f: string) => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
export const net = new TrackNetwork(json('track.json') as TrackFile);
export const stations = json('stations.json') as StationData[];
export const timetable = json('timetable.json');
export const world: SimWorld = { net, stations, timetable };

export const start = (p: Partial<StartOptions> = {}): StartOptions => ({
  dir: 'out', station: 0, units: 1, livery: 'turquoise', timeOfDay: 14 * 3600, day: 'weekday', auto: false, ...p,
});

export function runAuto(dir: 'out' | 'in', dt = 0.05): { minutes: number; stops: number[]; maxOver: number; overTime: number; endS: number } {
  const station = dir === 'out' ? 0 : 19;
  const sim = createSimulation(world, start({ dir, station, auto: true, timeOfDay: 14 * 3600 }));
  const stops: number[] = [];
  let maxOver = 0, overTime = 0, t = 0;
  const limit = 56 * 60;
  while (t < limit) {
    sim.step(dt); t += dt;
    for (const e of sim.drainEvents()) if (e.type === 'arrive') stops.push(e.station);
    const over = sim.indicators.speedKmh - sim.indicators.speedLimitKmh;
    if (over > maxOver) maxOver = over;
    if (over > 3) overTime += dt;
    const last = dir === 'out' ? 19 : 0;
    if (stops.includes(last) && Math.abs(sim.player.speed) < 0.4) break;
  }
  return { minutes: t / 60, stops, maxOver, overTime, endS: sim.player.s };
}

export function checkAuto(dir: 'out' | 'in'): void {
  const r = runAuto(dir);
  expect(r.minutes, `${dir} menetidő`).toBeGreaterThanOrEqual(46);
  expect(r.minutes, `${dir} menetidő`).toBeLessThanOrEqual(50);
  const want = dir === 'out' ? [...Array(19).keys()].map((i) => i + 1) : [...Array(19).keys()].map((i) => 18 - i);
  for (const s of want) expect(r.stops, `${dir} megálló ${s}`).toContain(s);
  expect(r.maxOver, `${dir} túllépés`).toBeLessThanOrEqual(3.05);
  expect(r.overTime, `${dir} tartós túllépés`).toBeLessThan(8);
}
