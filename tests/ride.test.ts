// Kocsimozgás: nyugalom állva, korlátos lengés menetben, helyes előjelek; a kerekek a sínen maradnak.
import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import { AXLES, CarRide, JOINT, overJoint, TrainRide } from '../src/sim/ride.ts';
import { rideGain, swayMatrix } from '../src/vehicle/train.ts';
import { world } from './world.ts';

const net = world().track, flat = 13900; // egyenes, túlemelés nélküli hely keresése lejjebb
const calmSpot = (() => { for (let s = 200; s < net.out.length - 300; s += 20) if (Math.abs(net.out.at(s).cant) < 1e-4 && Math.abs(net.out.curvature(s)) < 1e-5 && Math.abs(net.out.at(s - 60).cant) < 1e-4) return s; return flat; })();
const sum = (r: CarRide) => Math.abs(r.pitch.x) + Math.abs(r.roll.x) + Math.abs(r.heave.x) + Math.abs(r.side.x);
describe('kocsimozgás', () => {
  it('állva nyugodt; fékezéskor az orr lebillen és a fej előremegy, gyorsításkor fordítva', () => {
    const t = new TrainRide(net, 'out', 3); for (let i = 0; i < 300; i++) t.step(1 / 60, calmSpot, 1, 0); expect(t.cars.map(sum).reduce((a, b) => a + b)).toBeLessThan(1e-3);
    const run = (a: number) => { const r = new TrainRide(net, 'out', 3); let v = a < 0 ? 14 : 0, p = 0, h = 0, n = 0; for (let i = 0; i < 300; i++) { v += a / 60; r.step(1 / 60, calmSpot, 1, Math.max(0, v)); if (i > 120) { p += r.cars[0].pitch.x; h += r.head.x; n++; } } return [p / n, h / n]; };
    const [pb, hb] = run(-1), [pg, hg] = run(1); expect(pb).toBeGreaterThan(0.003); expect(hb).toBeGreaterThan(0.015); expect(pg).toBeLessThan(-0.003); expect(hg).toBeLessThan(-0.015);
  });
  it.each([20, 60, 120])('a teljes vonalon %i képkockánál is érezhető, de korlátos', (hz) => {
    for (const id of ['out', 'in'] as const) { const t = new TrainRide(net, id, 3), m = [0, 0, 0, 0], L = net.path(id).length; for (let s = 60; s < L - 5; s += (16.5 / hz) * 1) { t.step(1 / hz, s, 1, 16.5); const r = t.cars[0]; [r.pitch.x, r.roll.x, r.heave.x, r.side.x].forEach((x, i) => { m[i] = Math.max(m[i], Math.abs(x)); }); }
      expect(m[0], 'bólintás').toBeLessThan(0.02); expect(m[1], 'dőlés').toBeLessThan(0.075); expect(m[2], 'rugózás').toBeLessThan(0.05); expect(m[3], 'oldalkitérés').toBeLessThan(0.12); expect(m[1]).toBeGreaterThan(0.005); expect(m[2]).toBeGreaterThan(0.006); }
  });
  it('az illesztésen kocsinként négyszer zökken, helyváltoztatás (új menet) nem lök', () => {
    let hits = 0; for (let s = 1000; s < 1000 + JOINT; s += 0.25) for (const a of AXLES) if (overJoint(s - a, s + 0.25 - a)) hits++; expect(hits).toBe(4);
    const r = new CarRide(); r.step(1 / 60, 500, 15, 0, 0); const v = r.heave.v; r.step(1 / 60, 900, 15, 0, 0); expect(Math.abs(r.heave.v - v)).toBeLessThan(0.02);
  });
  it('a szekrény mozgása kikapcsolható, és megfordított kocsinál ugyanabba a világirányba dől', () => {
    const r = new CarRide(); r.roll.x = 0.02; r.side.x = 0.03; r.pitch.x = 0.01; const a = swayMatrix(r, 1, new Matrix4()), b = new Matrix4().makeRotationY(Math.PI).multiply(swayMatrix(r, -1, new Matrix4())).multiply(new Matrix4().makeRotationY(-Math.PI)); a.elements.forEach((x, i) => expect(b.elements[i]).toBeCloseTo(x, 6));
    rideGain.value = 0; swayMatrix(r, 1, a).elements.forEach((x, i) => expect(x).toBeCloseTo(new Matrix4().elements[i], 9)); rideGain.value = 1;
  });
});
