// A forgalom valódi úthálózaton: hely, magasság, folytonosság, elakadás, jelzőlámpa. Külön fájlban, hogy a többi teszttel párhuzamosan fusson.
import { describe, expect, it } from 'vitest';
import { buildRoadGraph, roadHeights, RoadTraffic, stepCars } from '../src/render/dyn/cars.ts';
import { buildLights, LightGroup, PLAN } from '../src/render/dyn/lights.ts';
import { carGeometry, carLightGeometry, CAR_KINDS } from '../src/render/mdl/cars.ts';
import { env } from '../src/world/layers/env/env.ts';
import { world } from './world.ts';

const w = world(), roads = env(w).roads, h = roadHeights(roads, (x, y) => w.ground.heightAt(x, y)), g = buildRoadGraph(w.osm.file), { lamps, groups } = buildLights(w.osm.file, g, roads, w.track);
describe('forgalom', () => {
  it.each([1172, 3270, 6559, 23250])('km %i: nincs érvénytelen hely, ugrás, letérés és beragadás', (km) => {
    const t = new RoadTraffic(g, h), p = w.track.out.at(km), last = new Map<number, [number, number]>(); let far = 0, n = 0, jump = 0;
    for (let i = 0; i < 1800; i++) { for (const q of groups) q.update(0.05); t.update(p.x, p.y, 0.9, [], 0.05); for (const c of t.cars) { if (![c.x, c.y, c.h, c.heading, c.yaw!, c.speed].every(Number.isFinite)) throw new Error(`érvénytelen autó: ${JSON.stringify(c)}`); const q = last.get(c.id); if (q && Math.hypot(q[0] - c.x, q[1] - c.y) > 2.2) jump++; last.set(c.id, [c.x, c.y]); if (i % 60 === 0) { n++; if (roads.edge(c.x, c.y, 4) > 1.2 && Math.abs(c.h - w.ground.heightAt(c.x, c.y)) < 1.5) far++; } } }
    expect(t.cars.length).toBeGreaterThan(30); expect(jump, 'ugrás').toBe(0); expect(far / n, 'letér').toBeLessThan(0.03); expect(t.cars.filter((c) => (c.wait ?? 0) > 60).length / t.cars.length, 'beragadt').toBeLessThan(0.05);
  }, 20000);
  it('az oszlopok nem állnak úttesten vagy vágányon, minden lámpás útnak van megállási vonala', () => {
    expect(groups.length).toBeGreaterThan(25); for (const k of ['post', 'arm', 'walk'] as const) expect(lamps.filter((q) => q.kind === k).length, k).toBeGreaterThan(20);
    for (const q of lamps) { expect(roads.edge(q.x, q.y, 4)).toBeGreaterThan(0); expect(roads.track(q.x, q.y)).toBeGreaterThan(2.3); } for (const v of g.ways) for (const q of v.stops ?? []) { expect(q.s).toBeGreaterThan(0); expect(q.s).toBeLessThan(v.length); }
  });
  it('a pirosnál érkező autó megáll a vonal előtt, zöldnél továbbmegy', () => {
    const wi = g.ways.findIndex((v) => (v.stops ?? []).some((q) => q.dir === 1 && q.s > 60 && q.s < v.length - 5)), v = g.ways[wi], stop = v.stops!.find((q) => q.dir === 1 && q.s > 60 && q.s < v.length - 5)!, G = stop.group, c = { id: 1, way: wi, s: stop.s - 45, dir: 1 as const, speed: 10, cruise: 10, x: 0, y: 0, h: 0, heading: 0, paint: 0 };
    G.axis = stop.axis ? 0 : 1; G.step = 'green'; stepCars([c], g, [], h, 0); for (let i = 0; i < 300; i++) stepCars([c], g, [], h, 0.05); expect(c.speed).toBeLessThan(0.2); expect(c.s + 2.3).toBeLessThan(stop.s + 0.5); expect(stop.s - c.s).toBeLessThan(6); G.axis = stop.axis; for (let i = 0; i < 60; i++) stepCars([c], g, [], h, 0.05); expect(c.speed).toBeGreaterThan(3);
  });
  it('az átjárókban a burkolat a sínkorona alatt marad, de legfeljebb 4 cm-rel', () => {
    for (const c of w.track.crossings.filter((q) => q.kind === 'road' && roads.cross.some((r) => Math.hypot(r.x - q.x, r.y - q.y) < 1))) { const p = w.track.out.project(c.x, c.y, 9), q = w.track.in.project(c.x, c.y, 9), best = [p && { t: w.track.out, ...p }, q && { t: w.track.in, ...q }].filter((v) => !!v).sort((a, b) => a!.dist - b!.dist)[0]; if (!best || best.dist > 0.3) continue; const d = best.t.at(best.s).h - roads.base(c.x, c.y); expect(d, `átjáró km ${c.km}`).toBeGreaterThan(0); expect(d, `átjáró km ${c.km}`).toBeLessThan(0.04); }
  });
});
describe('jelzőlámpa-vezérlő', () => {
  const run = (G: LightGroup, sec: number, closed: (t: number) => boolean, f: (t: number) => void) => { for (let t = 0; t < sec; t += 0.1) { G.update(0.1, closed(t)); f(t); } };
  it('a két irány sosem szabad egyszerre, zöld után mindig sárga jön, piros után piros-sárga', () => {
    const G = new LightGroup(0, 0, 5), last = [G.state(0), G.state(1)], next = { green: 'yellow', yellow: 'red', red: 'redyellow', redyellow: 'green' }, seen = new Set<string>();
    run(G, 200, () => false, () => { const s = [G.state(0), G.state(1)]; expect(s.filter((q) => q !== 'red').length).toBeLessThan(2); s.forEach((q, i) => { seen.add(i + q); if (q !== last[i]) { expect(q).toBe(next[last[i]]); last[i] = q; } }); }); expect(seen.size).toBe(8);
  });
  it('a gyalogos csak álló járműiránynál kap zöldet, és a jármű zöldje előtt a zebra kiürülhet', () => {
    const G = new LightGroup(0, 0, 2); let walked = 0, since = 99; run(G, 200, () => false, () => { for (const a of [0, 1] as const) if (G.walk(a) !== 'stop') { expect(G.state(a)).toBe('red'); walked++; } since = G.walk(0) === 'stop' ? since + 0.1 : 0; if (G.state(0) === 'green' && since < 50) expect(since).toBeGreaterThan(PLAN.walkEnd); }); expect(walked).toBeGreaterThan(200);
  });
  it('zárt sorompónál a vágányt keresztező irány sárgán át pirosra vált, és nyitásig piros marad', () => {
    const G = new LightGroup(0, 0, 3); G.rail = [1]; G.railAxis = 1; G.axis = 1; G.step = 'green'; G.left = 15; const log: string[] = []; run(G, 90, (t) => t > 2 && t < 70, (t) => { const s = G.state(1); if (log.at(-1) !== s) log.push(s); if (t > 6 && t < 70) expect(s, `t=${t}`).toBe('red'); if (t > 12 && t < 70) expect(G.state(0)).toBe('green'); }); expect(log.slice(0, 3)).toEqual(['green', 'yellow', 'red']);
  });
  it('a vonal mellett van összehangolt csomópont', () => { expect(groups.filter((q) => q.rail.length).length).toBeGreaterThan(4); });
});
describe('járműmodellek', () => {
  it.each(CAR_KINDS)('%s: ép háló, valós méret, keret a háromszögszámra', (k) => {
    for (const lod of [0, 1] as const) { const m = carGeometry(k, lod), p = m.attributes.position.array, n = m.attributes.normal.array; expect([...p].every(Number.isFinite)).toBe(true); for (let i = 0; i < n.length; i += 3) expect(Math.hypot(n[i], n[i + 1], n[i + 2])).toBeCloseTo(1, 3); m.computeBoundingBox(); const b = m.boundingBox!; expect(Math.abs(b.min.y)).toBeLessThan(0.01); expect(b.max.x - b.min.x).toBeLessThan(3.1); expect(b.max.z - b.min.z).toBeGreaterThan(3.9); expect(m.index!.count / 3).toBeLessThan(lod ? 1600 : 5200); }
    expect(carLightGeometry(k).index!.count).toBeGreaterThan(0);
  });
});
