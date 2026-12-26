// Élet-réteg mozgáslogika: Node, three és WebGL nélkül a tiszta függvényeken át.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TrackNetwork } from '../src/core/track.ts';
import type { OsmFile, StationData, TrackFile } from '../src/core/types.ts';
import { createSimulation } from '../src/sim/simulation.ts';
import { spawnPeople, stepPeople } from '../src/render/dyn/people.ts';
import { buildRoadGraph, crossingGates, nearTrack, pointOnWay, spawnCars, stepCars } from '../src/render/dyn/cars.ts';

const D = path.resolve(import.meta.dirname, '../public/data');
const json = (f: string) => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
const net = new TrackNetwork(json('track.json') as TrackFile);
const stations = json('stations.json') as StationData[];
const osm = json('osm.json') as OsmFile;
const timetable = json('timetable.json');
const heightAt = () => 120;

describe('utasok', () => {
  it('determinisztikus, megállónként kevés, nem ezres tömeg', () => {
    const a = spawnPeople(stations, net, heightAt), b = spawnPeople(stations, net, heightAt);
    expect(a.length).toBe(b.length);
    expect(a.length).toBeGreaterThan(20);
    expect(a.length).toBeLessThan(220);
    expect(a.map((p) => `${p.id}:${p.x.toFixed(2)}:${p.shirt}`)).toEqual(b.map((p) => `${p.id}:${p.x.toFixed(2)}:${p.shirt}`));
    const bySt = new Map<number, number>();
    for (const p of a) if (p.kind === 'platform') bySt.set(p.station, (bySt.get(p.station) ?? 0) + 1);
    for (const n of bySt.values()) expect(n).toBeLessThanOrEqual(12);
  });

  it('vonat érkezésekor a peron széle felé indul, közben a váróhelyen áll', () => {
    const people = spawnPeople(stations, net, heightAt);
    const sim = createSimulation({ net, stations, timetable }, { dir: 'out', station: 12, units: 1, livery: 'turquoise', timeOfDay: 3 * 3600, day: 'sunday', auto: false });
    const kerepes = people.filter((p) => p.station === 12 && p.kind === 'platform');
    expect(kerepes.length).toBeGreaterThan(1);
    const p0 = kerepes[0], waitD = Math.hypot(p0.x - p0.waitX, p0.y - p0.waitY);
    expect(waitD).toBeLessThan(0.05);
    sim.player.s = net.out.data.stops[12] - 400; sim.player.speed = 0;
    for (let i = 0; i < 20; i++) stepPeople(people, stations, net, sim, 0.05);
    const still = kerepes[0];
    expect(Math.hypot(still.x - still.waitX, still.y - still.waitY)).toBeLessThan(0.15);
    sim.player.s = net.out.data.stops[12] - 40; sim.player.speed = 8;
    for (let i = 0; i < 80; i++) stepPeople(people, stations, net, sim, 0.05);
    const moved = kerepes[0];
    expect(moved.mode).toBe('edge');
    expect(Math.hypot(moved.x - moved.edgeX, moved.y - moved.edgeY)).toBeLessThan(Math.hypot(moved.waitX - moved.edgeX, moved.waitY - moved.edgeY) - 0.3);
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

  it('nyitott sorompónál nem kényszerít megállást a kapulogika önmagában', () => {
    const sim = createSimulation({ net, stations, timetable }, { dir: 'out', station: 0, units: 1, livery: 'turquoise', timeOfDay: 3 * 3600, day: 'sunday', auto: false });
    sim.step(0.05);
    const gates = crossingGates(net.crossings, sim);
    const g133 = gates.find((q) => q.node === 1145943498)!;
    expect(g133.closed).toBe(false);
  });
});
