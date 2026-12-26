// Megálló 4: Mátyásföld, repülőtér. Oldalperonok, üveges várók, Baross Gábor utcai átjáró.
import type { StationDef, StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';
import {
  kitPlatformStrip, kitNameSign, kitTimetable, kitShelter, kitBench, kitBin, kitLamp, kitRailing, PLATFORM_H,
} from './kit/index.ts';

function warn(i: StationInput, km: number, d: number): void {
  i.b.with(i.world.track.out.frame(km, d, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.b.use('st_metal', [0, 260], true).hex(0x6a7074).cyl([0, 0, 0], [0, 2.2, 0], 0.028);
    i.signs.panel(i.b, 'vigyazz-vonat', 0, 1.9, 0.03, 0.95, 0.55, textSign('Vigyázz, ha jön a vonat!\nBeware of the trains!', { bg: '#f4f0e4', fg: '#1a1a1a', weight: '700', scale: 0.38 }), { double: true, ppm: 160 });
  });
}

function nandiSign(i: StationInput): void {
  // Nándi konyhája, OSM 314167635. Tömeget az épületréteg adja.
  i.b.with(i.world.track.out.frame(4447.4, -18.4, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.b.use('st_concrete', [0, 420], true).hex(0x3a2a22).box(0, 2.55, 0, 8.4, 0.7, 0.12);
    i.signs.panel(i.b, 'nandi-konyhaja', 0, 2.9, 0.08, 7.6, 0.55, textSign('Nándi Konyhája', { bg: '#2a221c', fg: '#f0e6d0', weight: '700' }), { ppm: 140 });
  });
}

function crossingGear(i: StationInput): void {
  for (const d of [-6.2, 8.8]) for (const km of [4466, 4478]) {
    i.b.with(i.world.track.out.frame(km, d, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
      i.b.use('st_metal', [0, 280], true).hex(0x222222).cyl([0, 0, 0], [0, 1.05, 0], 0.06, 0.06, 7);
      i.b.use('st_paint', [0, 280], true).hex(0xe0c020).cyl([0, 0.35, 0], [0, 0.55, 0], 0.065, 0.065, 7);
      i.b.hex(0xe0c020).cyl([0, 0.75, 0], [0, 0.95, 0], 0.065, 0.065, 7);
    });
  }
  warn(i, 4464, -4.9);
  warn(i, 4464, 8.5);
}

function build(i: StationInput): void {
  const out = i.world.track.out, inn = i.world.track.in;
  // A: OSM 99059654 s 4344–4463; 99059764 in s 20241–20361. Belső él 1,55 m C.
  kitPlatformStrip(i, { path: out, s0: 4344, s1: 4463, latInner: -1.55, latOuter: -4.70, surface: 'asphalt', yellow: true, white: true });
  kitPlatformStrip(i, { path: inn, s0: 20241, s1: 20361, latInner: -1.55, latOuter: -4.55, surface: 'asphalt', yellow: true, white: true });
  kitRailing(i, { path: out, s0: 4344, s1: 4463, lateral: -4.7, kind: 'mesh', height: 1.2, up: PLATFORM_H });
  kitRailing(i, { path: inn, s0: 20241, s1: 20361, lateral: -4.55, kind: 'mesh', height: 1.2, up: PLATFORM_H });
  kitNameSign(i, { path: out, s: 4408, lateral: -3.3 });
  kitNameSign(i, { path: inn, s: 20300, lateral: -3.2 });
  kitTimetable(i, { path: out, s: 4416, lateral: -3.5 });
  kitTimetable(i, { path: inn, s: 20292, lateral: -3.4 });
  kitShelter(i, { path: out, s: 4396, lateral: -3.7, type: 'glass' });
  kitShelter(i, { path: inn, s: 20312, lateral: -3.55, type: 'glass' });
  kitBench(i, { path: out, s: 4396, lateral: -3.7, kind: 'green' });
  kitBench(i, { path: inn, s: 20312, lateral: -3.55, kind: 'green' });
  kitBin(i, { path: out, s: 4424, lateral: -4.3 });
  kitBin(i, { path: inn, s: 20280, lateral: -4.2 });
  kitLamp(i, { path: out, s: 4364, lateral: -4.5 });
  kitLamp(i, { path: out, s: 4444, lateral: -4.5 });
  kitLamp(i, { path: inn, s: 20260, lateral: -4.35 });
  kitLamp(i, { path: inn, s: 20340, lateral: -4.35 });
  nandiSign(i);
  crossingGear(i);
  i.b.with(out.frame(4418, -7.4, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.b.use('st_metal', [0, 260], true).hex(0x6a7074).cyl([0, 0, 0], [0, 2.3, 0], 0.03);
    i.signs.panel(i.b, 'zona30-rep', 0, 2.05, 0.03, 0.5, 0.62, textSign('30\nZÓNA', { bg: '#f4f0e4', fg: '#b01010', weight: '700', border: '#b01010', scale: 0.42 }), { double: true, ppm: 180 });
  });
}

export const station: StationDef = { index: 4, build };
