// Szimuláció: Node, three nélkül. A végigvezetés irányonként külön fájlban van (sim_auto_*.test.ts), hogy párhuzamosan fusson.
import { describe, expect, it } from 'vitest';
import { createSimulation } from '../src/sim/simulation.ts';
import { net, start, stations, world } from './lib/sim.ts';

describe('szimuláció', () => {
  it('nyitott ajtóval nem indul', () => {
    const sim = createSimulation(world, start({ auto: false, station: 1 }));
    const c = sim.controls;
    c.set('rogzitofek', 0); c.set('knorr', 1); c.set('villamosfek', 0);
    c.set('villa', 8); c.set('menetgomb', 2); c.set('aramszedo', 1); c.set('foaramkor', 1);
    for (let i = 0; i < 40; i++) sim.step(0.05);
    // álljunk meg, nyissunk ajtót a peron oldalán
    sim.player.speed = 0;
    const sideLeft = true; // Rákosfalva kifelé: a közelebbi peron left
    c.set(sideLeft ? 'ajto_bal' : 'ajto_jobb', 1);
    for (let i = 0; i < 50; i++) sim.step(0.05);
    expect(sim.player.doorL + sim.player.doorR).toBeGreaterThan(0.5);
    const s0 = sim.player.s;
    c.set('villa', 8); c.set('menetgomb', 2);
    for (let i = 0; i < 80; i++) sim.step(0.05);
    expect(Math.abs(sim.player.s - s0)).toBeLessThan(0.4);
    expect(sim.indicators.speedKmh).toBeLessThan(0.5);
  });

  it('ajtó csak állva és a peron oldalán nyílik', () => {
    const sim = createSimulation(world, start({ auto: false, station: 1 }));
    const c = sim.controls;
    c.set('rogzitofek', 0);
    // menet közben
    sim.player.speed = 8;
    c.set('ajto_bal', 1); c.set('ajto_jobb', 1);
    for (let i = 0; i < 30; i++) { sim.player.speed = 8; sim.step(0.05); }
    expect(sim.player.doorL).toBeLessThan(0.05);
    expect(sim.player.doorR).toBeLessThan(0.05);
    // állva, rossz oldal: Rákosfalva kifelé közelebbi peron left → jobb nem nyílik
    sim.player.speed = 0; sim.player.s = net.out.data.stops[1];
    c.set('ajto_bal', 0); c.set('ajto_jobb', 1);
    for (let i = 0; i < 40; i++) sim.step(0.05);
    expect(sim.player.doorR).toBeLessThan(0.05);
    c.set('ajto_jobb', 0); c.set('ajto_bal', 1);
    for (let i = 0; i < 50; i++) sim.step(0.05);
    expect(sim.player.doorL).toBeGreaterThan(0.8);
  });

  it('délután van ellenvonat a traffic-ban', () => {
    const sim = createSimulation(world, start({ auto: false, dir: 'out', station: 0, timeOfDay: 14 * 3600 }));
    sim.step(0.05);
    const opp = sim.traffic.filter((t) => t.track === 'in');
    expect(opp.length).toBeGreaterThan(0);
    expect(opp[0].s).toBeGreaterThan(0);
  });

  it('útátjáró zár, amikor a vonat közeledik', () => {
    const node = 1145943498; // km ~13314, közúti átjáró
    const sim = createSimulation(world, start({ auto: false, station: 12 }));
    const km = 13314.4;
    sim.player.s = km - 180;
    sim.player.speed = 14;
    let closed = false, warned = false;
    for (let i = 0; i < 200; i++) {
      sim.controls.set('rogzitofek', 0);
      sim.step(0.05);
      const st = sim.crossing(node);
      if (st.warning) warned = true;
      if (st.barrier > 0.85) closed = true;
    }
    expect(warned).toBe(true);
    expect(closed).toBe(true);
  });

  it('gyorsulás és üzemi fék az ADATLAP közelében', () => {
    const sim = createSimulation(world, start({ auto: false, station: 3, dir: 'out' }));
    const c = sim.controls;
    c.set('rogzitofek', 0); c.set('knorr', 1); c.set('villamosfek', 0);
    c.set('aramszedo', 1); c.set('foaramkor', 1); c.set('villa', 8);
    // várjuk a légfék oldását
    for (let i = 0; i < 40; i++) sim.step(0.05);
    c.set('menetgomb', 2);
    let v0 = 0, tAcc = 0, started = false;
    for (let i = 0; i < 800; i++) {
      sim.step(0.05);
      if (!started && sim.indicators.speedKmh > 2) { started = true; v0 = sim.player.speed; tAcc = 0; }
      if (started) tAcc += 0.05;
      if (sim.indicators.speedKmh >= 40) break;
    }
    const a = (sim.player.speed - v0) / Math.max(0.2, tAcc);
    expect(a).toBeGreaterThan(0.31);
    expect(a).toBeLessThan(1.24);

    // gyorsítsunk ~50 km/h-ra, majd üzemi légfék
    for (let i = 0; i < 400 && sim.indicators.speedKmh < 50; i++) sim.step(0.05);
    c.set('menetgomb', 0); c.set('villa', 3); c.set('knorr', 11);
    for (let i = 0; i < 20; i++) sim.step(0.05);
    const vb = sim.player.speed, tb0 = 0;
    let tb = tb0;
    for (let i = 0; i < 200; i++) {
      sim.step(0.05); tb += 0.05;
      if (sim.player.speed < 8) break;
    }
    const dec = (vb - sim.player.speed) / Math.max(0.2, tb);
    expect(dec).toBeGreaterThan(0.65);
    expect(dec).toBeLessThan(2.6);
  });
});
