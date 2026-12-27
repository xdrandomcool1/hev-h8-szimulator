// Élet-réteg mozgáslogika: Node, three és WebGL nélkül a tiszta függvényeken át.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TrackNetwork } from '../src/core/track.ts';
import type { OsmFile, StationData, TrackFile } from '../src/core/types.ts';
import { createSimulation } from '../src/sim/simulation.ts';
import { type Peron, spawnPeople, stepPeople } from '../src/render/dyn/people.ts';
import { platformSide } from '../src/sim/doors.ts';
import { Riders, seats } from '../src/people/riders.ts';
import { buildRoadGraph, crossingGates, nearTrack, pointOnWay, RoadTraffic, spawnCars, stepCars } from '../src/render/dyn/cars.ts';

const D = path.resolve(import.meta.dirname, '../public/data');
const json = (f: string) => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
const net = new TrackNetwork(json('track.json') as TrackFile);
const stations = json('stations.json') as StationData[];
const osm = json('osm.json') as OsmFile;
const timetable = json('timetable.json');
const perons = json('perons.json') as Peron[];
const heightAt = () => 120;

describe('utasok', () => {
  it('minden megálló mindkét irányában van peron, és az ajtó arra nyílik', () => {
    expect(perons.length).toBe(40);
    for (const p of perons) { expect(p.pts.length, `${stations[p.station].name} ${p.track}`).toBeGreaterThan(30); expect(p.side < 0 ? 'left' : 'right', `${stations[p.station].name} ${p.track}`).toBe(platformSide(stations[p.station], p.track)); }
  });
  it('determinisztikus, és senki nem áll a vágányon', () => {
    const a = spawnPeople(perons, net, heightAt), b = spawnPeople(perons, net, heightAt); expect(JSON.stringify(a)).toBe(JSON.stringify(b)); expect(a.length).toBeGreaterThan(150); expect(a.length).toBeLessThan(700);
    for (const p of a) if (p.node === undefined) for (const t of [net.out, net.in]) { const q = t.project(p.x, p.y, 5); expect(!q || q.dist > 1.9, `${p.id} ${q?.dist}`).toBe(true); }
  });
  it('nyitott ajtónál felszállnak, zárt ajtónál a peronon maradnak', () => {
    const people = spawnPeople(perons, net, heightAt), sim = createSimulation({ net, stations, timetable }, { dir: 'out', station: 12, units: 1, livery: 'turquoise', timeOfDay: 3 * 3600, day: 'sunday', auto: false }), me = people.filter((p) => p.id.startsWith('p12|out') && !p.reserve);
    expect(me.length).toBeGreaterThan(3); for (let i = 0; i < 200; i++) stepPeople(people, perons, net, sim, 0.05); expect(me.every((p) => p.mode === 'wait')).toBe(true);
    sim.player.doorL = 1; for (let i = 0; i < 900; i++) stepPeople(people, perons, net, sim, 0.05); expect(me.filter((p) => p.mode === 'gone').length).toBeGreaterThan(me.length * 0.7);
  });
});

describe('utasok a kocsiban', () => {
  it('az ADATLAP szerinti ülőhelyek a kocsi belsejében vannak', () => { const m = seats(true).filter((q) => q.sit), p = seats(false).filter((q) => q.sit); expect(m.length).toBeGreaterThan(45); expect(p.length).toBeGreaterThan(m.length); for (const q of [...m, ...p]) { expect(Math.abs(q.x)).toBeLessThan(1.15); expect(Math.abs(q.z)).toBeLessThan(8.3); } });
  it('a felszálló leül, a leszálló kimegy a nyitott ajtón, csukottnál bent marad', () => {
    const r = new Riders(3, 0.4, 5), full = r.list.filter((q) => q.phase === 'stay').length; expect(r.enter(0, 1, 1, 2, [0, 0, 0, 0, 0, 0, 0, 0, 1])).toBe(true); const me = r.list.find((q) => q.phase === 'in')!; let out = 0;
    for (let i = 0; i < 1200; i++) r.step(0.05, () => 0, () => { out++; }); expect(me.phase).toBe('stay'); expect(Math.hypot(me.x - me.seat.x, me.z - me.seat.z)).toBeLessThan(0.06); expect(me.down).toBe(1); expect(out).toBe(0);
    for (let i = 0; i < 1200; i++) r.step(0.05, () => 1, () => { out++; }); expect(out).toBeGreaterThan(0); expect(r.list.filter((q) => q.phase === 'stay').length).toBe(full + 1 - out);
  });
});

describe('autók', () => {
  it('OSM-úthálózat épül, az autók mennek, determinisztikusak', () => {
    const g = buildRoadGraph(osm);
    expect(g.ways.length).toBeGreaterThan(200);
    const near = nearTrack(net), a = spawnCars(g, heightAt, near, net.crossings), b = spawnCars(g, heightAt, near, net.crossings);
    expect(a.length).toBe(b.length);
    expect(a.length).toBeGreaterThan(10);
    expect(a.some((c) => Math.hypot(c.x - 10232.7, c.y - 6812.1) < 220)).toBe(true);
    expect(a.length).toBeLessThanOrEqual(72);
    expect(a[0].x).toBeCloseTo(b[0].x, 5);
    const x0 = a[0].x, y0 = a[0].y;
    stepCars(a, g, [], heightAt, 0.5);
    expect(Math.hypot(a[0].x - x0, a[0].y - y0)).toBeGreaterThan(0.4);
  });

  it('zárt vagy figyelmeztető sorompónál megáll', () => {
    const g = buildRoadGraph(osm);
    const wi = g.ways.findIndex((w) => w.id === 1377578737);
    expect(wi).toBeGreaterThanOrEqual(0);
    const w = g.ways[wi], cross = net.crossings.find((c) => c.kind === 'road' && c.node === 1145943498)!;
    let bestS = 0, bestD = 1e9;
    for (let s = 0; s <= w.length; s += 0.5) {
      const q = pointOnWay(w, s), d = Math.hypot(q.x - cross.x, q.y - cross.y); if (d < bestD) { bestD = d; bestS = s; }
    }
    const dir: 1 | -1 = bestS < w.length / 2 ? -1 : 1;
    const s0 = dir < 0 ? Math.min(w.length - 1, bestS + 14) : Math.max(1, bestS - 14);
    const car = { id: 1, way: wi, s: s0, dir, speed: 10, cruise: 10, x: 0, y: 0, h: 0, heading: 0, paint: 0xffffff };
    const sim = createSimulation({ net, stations, timetable }, { dir: 'out', station: 12, units: 1, livery: 'turquoise', timeOfDay: 14 * 3600, day: 'weekday', auto: false });
    sim.player.s = 13314.4 - 160; sim.player.speed = 14;
    for (let i = 0; i < 40; i++) sim.step(0.05);
    const gates = crossingGates(net.crossings, sim);
    expect(gates.some((q) => q.node === cross.node && q.closed)).toBe(true);
    const fake = [car];
    stepCars(fake, g, [], heightAt, 0);
    for (let i = 0; i < 80; i++) stepCars(fake, g, gates, heightAt, 0.05);
    expect(fake[0].speed).toBeLessThan(0.35);
    expect(Math.hypot(fake[0].x - cross.x, fake[0].y - cross.y)).toBeGreaterThan(5.5);
  });

  it('a játékos körüli forgalom sűrű, és az autók nem érnek egymásba', () => {
    const t = new RoadTraffic(buildRoadGraph(osm), heightAt), p = net.out.at(800); for (let i = 0; i < 1200; i++) t.update(p.x, p.y, 1, [], 0.05); expect(t.cars.length).toBeGreaterThan(40);
    let hit = 0; for (const a of t.cars) for (const b of t.cars) if (a.id < b.id && a.way === b.way && a.dir === b.dir && a.lane === b.lane && Math.hypot(a.x - b.x, a.y - b.y) < 3) hit++; expect(hit).toBeLessThanOrEqual(2);
  });

  it('nyitott sorompónál nem kényszerít megállást a kapulogika önmagában', () => {
    const sim = createSimulation({ net, stations, timetable }, { dir: 'out', station: 0, units: 1, livery: 'turquoise', timeOfDay: 3 * 3600, day: 'sunday', auto: false });
    sim.step(0.05);
    const gates = crossingGates(net.crossings, sim);
    const g133 = gates.find((q) => q.node === 1145943498)!;
    expect(g133.closed).toBe(false);
  });
});
