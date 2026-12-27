// Mentés és folytatás: a sérült mentés nem törheti el a játékot, a folytatott menet értékelése egyezik a megszakítás előttivel.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TrackNetwork } from '../src/core/track.ts';
import type { StationData, TrackFile } from '../src/core/types.ts';
import { createSimulation } from '../src/sim/simulation.ts';
import { parseRun, type SavedRun } from '../src/app/progress.ts';
import { Service } from '../src/app/service.ts';
import { Pad } from '../src/app/pad.ts';

const json = (f: string) => JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../public/data', f), 'utf8'));
const net = new TrackNetwork(json('track.json') as TrackFile), stations = json('stations.json') as StationData[], timetable = json('timetable.json');
const o = { dir: 'out' as const, station: 2, units: 1 as const, livery: 'turquoise' as const, timeOfDay: 14 * 3600, day: 'weekday' as const, auto: false };
const saved = (): SavedRun => { const sim = createSimulation({ net, stations, timetable }, o), v = new Service(); v.start(o, sim, stations, net); sim.player.s = net.out.data.stops[3] + 1.5; v.event({ type: 'arrive', station: 3 }, sim); return { v: 1, at: 1, o: { ...o, station: 3, timeOfDay: 14 * 3600 + 150 }, service: v.state(), drive: 'easy', weather: 'rain' }; };

describe('félbehagyott menet', () => {
  it('oda-vissza alakítás után ugyanaz', () => { const r = saved(); expect(parseRun(JSON.stringify(r))).toEqual(r); });
  it('sérült, idegen vagy végállomási mentésből nem lesz folytatás', () => {
    const r = saved(), bad = [null, '', '{', '{}', '[]', 'null', JSON.stringify({ ...r, v: 2 }), JSON.stringify({ ...r, o: { ...r.o, station: 99 } }), JSON.stringify({ ...r, o: { ...r.o, station: 19 } }), JSON.stringify({ ...r, o: { ...r.o, dir: 'fel' } }), JSON.stringify({ ...r, service: { ...r.service, score: null } }), JSON.stringify({ ...r, service: { ...r.service, stops: [{}] } })];
    for (const b of bad) expect(parseRun(b), String(b)).toBeNull();
  });
  it('a folytatott menet pontszáma és menetrendje a megszakítottat viszi tovább', () => {
    const r = saved(), sim = createSimulation({ net, stations, timetable }, r.o), a = new Service(), first = createSimulation({ net, stations, timetable }, o), b = new Service(); b.start(o, first, stations, net); a.start(r.o, sim, stations, net); a.restore(r.service);
    expect(a.score).toBe(r.service.score); expect(a.stops).toHaveLength(1); expect(a.planned(10)).toBeCloseTo(b.planned(10), 6); expect(sim.nextStation).toBe(4); expect(sim.player.s).toBeCloseTo(net.out.data.stops[3], 0);
  });
});
describe('játékvezérlő', () => {
  it('egy lenyomás egy lépés, elengedés után újra számít', () => {
    const btn = Array.from({ length: 17 }, () => ({ value: 0, pressed: false, touched: false })), got: string[] = [], horn: boolean[] = [], pad = new Pad(), old = Object.getOwnPropertyDescriptor(globalThis, 'navigator'); Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [{ connected: true, mapping: 'standard', buttons: btn, axes: [0, 0, 0, 0] }] } });
    const poll = () => pad.poll((a) => got.push(a), (v) => horn.push(v), () => {}); btn[7].value = 1; poll(); poll(); poll(); btn[7].value = 0; poll(); btn[7].value = 0.9; poll(); btn[2].value = 1; poll(); btn[2].value = 0; poll(); if (old) Object.defineProperty(globalThis, 'navigator', old);
    expect(got).toEqual(['up', 'up']); expect(horn).toEqual([true, false]);
  });
});
