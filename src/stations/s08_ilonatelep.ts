// Megálló 8: Ilonatelep. Két keskeny oldalperon a töltésen, zöld csőkorlát, A-peron várója, lépcsők Magtár utca és Szabadföld út felé.
import type { TrackPath } from '../core/track.ts';
import type { V2 } from '../core/mesh.ts';
import type { StationDef, StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';
import {
  kitNameSign, kitTimetable, kitShelter, kitBench, kitBin, kitLamp, kitRailing, kitMidFence, PLATFORM_H, EDGE_CLEAR,
} from './kit/index.ts';

const CLEAR = EDGE_CLEAR;
const PH = PLATFORM_H;
/** Ilonatelepi peronszélesség. B: 2019–2023 fotók, a vonat mellett keskeny aszfaltsáv. */
const WIDTH = 2.25;

type XY = [number, number];
const local = (x: number, y: number, ox: number, oy: number): V2 => [x - ox, -(y - oy)];
function atLat(path: TrackPath, s: number, lat: number): XY {
  const p = path.at(s); return [p.x + Math.sin(p.heading) * lat, p.y - Math.cos(p.heading) * lat];
}

function drawPlatform(i: StationInput, path: TrackPath, s0: number, s1: number, side: number): void {
  const { b, chunk } = i, n = Math.max(2, Math.round((s1 - s0) / 2.2));
  const inner: { x: number; y: number; h: number }[] = [], outer: { x: number; y: number; h: number }[] = [];
  for (let k = 0; k <= n; k++) {
    const s = s0 + ((s1 - s0) * k) / n, h = path.at(s).h;
    const [ix, iy] = atLat(path, s, side * CLEAR), [ox, oy] = atLat(path, s, side * (CLEAR + WIDTH));
    inner.push({ x: ix, y: iy, h }); outer.push({ x: ox, y: oy, h });
  }
  for (let k = 0; k < n; k++) {
    const a = inner[k], c = inner[k + 1], ao = outer[k], co = outer[k + 1];
    const Ai = local(a.x, a.y, chunk.ox, chunk.oy), Ci = local(c.x, c.y, chunk.ox, chunk.oy);
    const Ao = local(ao.x, ao.y, chunk.ox, chunk.oy), Co = local(co.x, co.y, chunk.ox, chunk.oy);
    const ya1 = a.h - chunk.oh + PH, yc1 = c.h - chunk.oh + PH, ya0 = a.h - chunk.oh - 0.38, yc0 = c.h - chunk.oh - 0.38;
    b.use('st_asphalt', [0, 1e9], true).color(1);
    if (side < 0) b.quadUp([Ai[0], ya1, Ai[1]], [Ao[0], ya1, Ao[1]], [Co[0], yc1, Co[1]], [Ci[0], yc1, Ci[1]]);
    else b.quad([Ao[0], ya1, Ao[1]], [Ai[0], ya1, Ai[1]], [Ci[0], yc1, Ci[1]], [Co[0], yc1, Co[1]]);
    b.use('st_concrete', [0, 1e9], true).color(0.76);
    b.quad([Ao[0], ya0, Ao[1]], [Co[0], yc0, Co[1]], [Co[0], yc1, Co[1]], [Ao[0], ya1, Ao[1]]);
    b.quad([Ci[0], yc0, Ci[1]], [Ai[0], ya0, Ai[1]], [Ai[0], ya1, Ai[1]], [Ci[0], yc1, Ci[1]]);
  }
  const band = (lat0: number, lat1: number, hex: number) => {
    b.use('st_paint', [0, 240], false).hex(hex);
    for (let k = 0; k < n; k++) {
      const sA = s0 + ((s1 - s0) * k) / n, sB = s0 + ((s1 - s0) * (k + 1)) / n;
      const a = atLat(path, sA, side * lat0), c = atLat(path, sB, side * lat0);
      const ai = atLat(path, sA, side * lat1), ci = atLat(path, sB, side * lat1);
      const A = local(a[0], a[1], chunk.ox, chunk.oy), C = local(c[0], c[1], chunk.ox, chunk.oy);
      const Ai = local(ai[0], ai[1], chunk.ox, chunk.oy), Ci = local(ci[0], ci[1], chunk.ox, chunk.oy);
      const yA = path.at(sA).h - chunk.oh + PH + 0.006, yB = path.at(sB).h - chunk.oh + PH + 0.006;
      if (side > 0) b.quadUp([A[0], yA, A[1]], [C[0], yB, C[1]], [Ci[0], yB, Ci[1]], [Ai[0], yA, Ai[1]]);
      else b.quad([C[0], yB, C[1]], [A[0], yA, A[1]], [Ai[0], yA, Ai[1]], [Ci[0], yB, Ci[1]]);
    }
  };
  band(CLEAR + 0.02, CLEAR + 0.14, 0xe8e4d8);
  band(CLEAR + 0.50, CLEAR + 0.60, 0xd4b02a);
  b.color(1);
}

function stairs(i: StationInput, path: TrackPath, s: number, side: number): void {
  const { b, chunk, world } = i;
  const lat0 = side * (CLEAR + WIDTH);
  const [x0, y0] = atLat(path, s, lat0);
  const rail = path.at(s).h + PH;
  let drop = 1.4;
  for (let extra = 1.2; extra <= 8; extra += 0.4) {
    const [x, y] = atLat(path, s, lat0 + side * extra);
    drop = Math.max(drop, rail - world.ground.heightAt(x, y));
  }
  drop = Math.min(drop, 4.2);
  const steps = Math.max(7, Math.round(drop / 0.17)), run = 0.28, rise = drop / steps;
  b.with(path.frame(s, lat0, 0, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('st_concrete', [0, 280], true).color(0.74);
    for (let k = 0; k < steps; k++) {
      const y = PH - (k + 1) * rise, z = side * (0.18 + k * run);
      b.box(0, y, z, 1.45, rise + 0.02, run);
    }
    b.use('st_metal', [0, 240], true).hex(0x2f6a38);
    const z1 = side * (0.18 + steps * run);
    b.tube([[-0.68, PH + 0.92, 0.05 * side], [-0.68, PH + 0.92 - drop, z1]], 0.02, 5, false);
    b.tube([[0.68, PH + 0.92, 0.05 * side], [0.68, PH + 0.92 - drop, z1]], 0.02, 5, false);
    b.color(1);
  });
}

function letter(i: StationInput, path: TrackPath, s: number, side: number, ch: string): void {
  const { b, signs, chunk } = i;
  b.with(path.frame(s, side * (CLEAR + 0.85), PH, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('st_metal', [0, 260], true).hex(0x2f6a38).cyl([0, 0, 0], [0, 2.25, 0], 0.032);
    signs.panel(b, `ilon-${ch}`, 0, 2.28, 0.03, 0.36, 0.36, textSign(ch, { bg: '#1f5fae', fg: '#fff', weight: '700' }), { double: true, ppm: 180 });
  });
}

function hSign(i: StationInput, path: TrackPath, s: number, side: number): void {
  const { b, signs, chunk } = i;
  b.with(path.frame(s, side * (CLEAR + WIDTH - 0.35), PH, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('metal', [0, 280], true).hex(0x8a9094).cyl([0, 0, 0], [0, 2.55, 0], 0.035);
    signs.panel(b, `ilon-H-${path.id}`, 0, 2.35, 0.03, 0.42, 0.42, textSign('H', { bg: '#f4f1e6', fg: '#1a1a1a', weight: '700', border: '#1a1a1a' }), { double: true, ppm: 180 });
  });
}

function warnSign(i: StationInput, km: number, d: number): void {
  const { b, signs, chunk } = i;
  b.with(i.world.track.out.frame(km, d, PH, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('metal', [0, 240], true).hex(0x6a7074).cyl([0, 0, 0], [0, 2.05, 0], 0.028);
    signs.panel(b, `vigyazz-ilon-${d}`, 0, 1.78, 0.03, 0.62, 0.42, textSign('Vigyázz!\nVonat!', { bg: '#f2c200', fg: '#1a1a1a', weight: '700', scale: 0.42 }), { double: true, ppm: 160 });
  });
}

function build(i: StationInput): void {
  const out = i.world.track.out, inn = i.world.track.in;
  // A: OSM 99059636, kifelé bal, s 7515–7623. B: OSM 99059899, befelé bal, s_in 17074–17189.
  const a0 = 7515.0, a1 = 7623.2, b0 = 17073.7, b1 = 17188.8;
  kitMidFence(i, 7518, 7620); // B: fotók
  drawPlatform(i, out, a0, a1, -1);
  drawPlatform(i, inn, b0, b1, -1);

  kitRailing(i, { path: out, s0: a0, s1: a1, lateral: -(CLEAR + WIDTH - 0.08), kind: 'green', up: PH });
  kitRailing(i, { path: inn, s0: b0, s1: b1, lateral: -(CLEAR + WIDTH - 0.08), kind: 'green', up: PH });

  const amid = (a0 + a1) / 2, bmid = (b0 + b1) / 2;
  kitNameSign(i, { path: out, s: amid - 6, lateral: -(CLEAR + WIDTH - 0.45) });
  kitNameSign(i, { path: inn, s: bmid + 6, lateral: -(CLEAR + WIDTH - 0.45) });
  kitShelter(i, { path: out, s: amid + 4, lateral: -(CLEAR + WIDTH - 0.95), type: 'glass' });
  kitBench(i, { path: out, s: amid + 4, lateral: -(CLEAR + WIDTH - 0.95), kind: 'green' });
  kitBench(i, { path: inn, s: bmid - 8, lateral: -(CLEAR + WIDTH - 0.7), kind: 'green' });
  kitBin(i, { path: out, s: amid + 12, lateral: -(CLEAR + WIDTH - 0.4) });
  kitBin(i, { path: inn, s: bmid - 14, lateral: -(CLEAR + WIDTH - 0.4) });
  kitTimetable(i, { path: out, s: a0 + 8, lateral: -(CLEAR + WIDTH - 0.4), title: 'Ilonatelep\nmenetrend' });
  kitTimetable(i, { path: inn, s: b1 - 8, lateral: -(CLEAR + WIDTH - 0.4), title: 'Ilonatelep\nmenetrend' });
  for (const s of [a0 + 14, amid, a1 - 12]) kitLamp(i, { path: out, s, lateral: -(CLEAR + WIDTH - 0.35) });
  for (const s of [b0 + 14, bmid, b1 - 12]) kitLamp(i, { path: inn, s, lateral: -(CLEAR + WIDTH - 0.35) });

  letter(i, out, a1 - 5, -1, 'A');
  letter(i, inn, b0 + 5, -1, 'B');
  hSign(i, out, a0 + 3, -1);
  hSign(i, inn, b1 - 3, -1);

  // lépcsők: A Magtár utca, B Szabadföld út (B: 2019-es fotók). A híd a pályarétegben van.
  stairs(i, out, a0 + 8, -1);
  stairs(i, inn, b1 - 8, -1);

  // gyalogos átjáró a peronok között (A: OSM crossing, fotó 2019)
  const crossKm = 7586.5;
  warnSign(i, crossKm, -(CLEAR + 0.7));
  warnSign(i, crossKm, CLEAR + 4.55);
}

export const station: StationDef = { index: 8, build };
