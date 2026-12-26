// Megálló 5: Mátyásföld, Imre utca. Oldalperonok, üveges váró, állomásépület, B+R.
import type { StationDef, StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';
import {
  kitPlatformStrip, kitNameSign, kitTimetable, kitShelter, kitBench, kitBin, kitLamp, kitRailing,
  PLATFORM_H, HEV_BLUE,
} from './kit/index.ts';

function warn(i: StationInput, km: number, d: number): void {
  i.b.with(i.world.track.out.frame(km, d, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.b.use('st_metal', [0, 260], true).hex(0x6a7074).cyl([0, 0, 0], [0, 2.2, 0], 0.028);
    i.signs.panel(i.b, 'vigyazz-vonat', 0, 1.9, 0.03, 0.95, 0.55, textSign('Vigyázz, ha jön a vonat!\nBeware of the trains!', { bg: '#f4f0e4', fg: '#1a1a1a', weight: '700', scale: 0.38 }), { double: true, ppm: 160 });
  });
}

function stationFront(i: StationInput): void {
  // OSM 987436016. Tömeget az épületréteg adja; a kék névtábla és a Café/bolt homlokzat a fotókról.
  i.b.with(i.world.track.out.frame(4917.4, -12.0, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.signs.panel(i.b, 'imre-nevtabla', 0, 3.15, 0.2, 3.4, 0.48, textSign('Mátyásföld, Imre utca', { bg: HEV_BLUE, fg: '#ffffff', weight: '700' }), { ppm: 160 });
    i.signs.panel(i.b, 'imre-cafe', -2.4, 2.35, 0.22, 2.2, 0.36, textSign('Café', { bg: '#6a2824', fg: '#f4ead8', weight: '700' }), { ppm: 160 });
  });
}

function bikeShelter(i: StationInput): void {
  // B+R OSM 13256750208, km 4905, lat +8.7. A
  i.b.with(i.world.track.out.frame(4905, 8.7, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.b.use('st_metal', [0, 280], true).hex(0x3a4248);
    for (const x of [-2.4, 2.4]) i.b.cyl([x, 0, -1.1], [x, 2.25, -1.1], 0.04, 0.04, 6).cyl([x, 0, 1.1], [x, 2.25, 1.1], 0.04, 0.04, 6);
    i.b.use('roof', [0, 280], true).hex(0x4a5550).box(0, 2.25, 0, 5.2, 0.08, 2.5);
    i.b.use('st_metal', [0, 200], true).hex(0x2a4a38);
    for (let k = -3; k <= 3; k++) i.b.box(k * 0.7, 0, 0, 0.06, 0.7, 0.7);
  });
}

function yellowBars(i: StationInput): void {
  for (const d of [-5.4, 8.2]) {
    i.b.with(i.world.track.out.frame(4923.2, d, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
      for (const x of [-1.6, -0.5, 0.6, 1.7]) {
        i.b.use('st_metal', [0, 240], true).hex(0xe0c020).cyl([x, 0, 0], [x, 0.95, 0], 0.035, 0.035, 6);
        i.b.hex(0x1a1a1a).cyl([x, 0.35, 0], [x, 0.5, 0], 0.038, 0.038, 6);
      }
      i.b.use('st_metal', [0, 240], true).hex(0xe0c020).tube([[-1.7, 0.92, 0], [1.8, 0.92, 0]], 0.03, 6, false);
    });
  }
}

function build(i: StationInput): void {
  const out = i.world.track.out, inn = i.world.track.in;
  // A: OSM 99059785 s 4789–4924; 99059623 in s 19782–19903. Belső él 1,55 m C.
  kitPlatformStrip(i, { path: out, s0: 4789, s1: 4924, latInner: -1.55, latOuter: -4.70, surface: 'asphalt', yellow: true, white: true });
  kitPlatformStrip(i, { path: inn, s0: 19782, s1: 19903, latInner: -1.55, latOuter: -4.55, surface: 'asphalt', yellow: true, white: true });
  kitRailing(i, { path: out, s0: 4789, s1: 4924, lateral: -4.7, kind: 'mesh', height: 1.22, up: PLATFORM_H });
  kitRailing(i, { path: inn, s0: 19782, s1: 19903, lateral: -4.55, kind: 'mesh', height: 1.22, up: PLATFORM_H });
  // vágányok közti kerítés. B: 2023-as fotók (5, 6, 11)
  kitRailing(i, { path: out, s0: 4796, s1: 4918, lateral: 1.95, kind: 'mesh', height: 1.15, up: 0 });
  kitNameSign(i, { path: out, s: 4860, lateral: -3.3 });
  kitNameSign(i, { path: inn, s: 19840, lateral: -3.2 });
  kitTimetable(i, { path: out, s: 4868, lateral: -3.5 });
  kitTimetable(i, { path: inn, s: 19832, lateral: -3.4 });
  kitShelter(i, { path: inn, s: 19850, lateral: -3.55, type: 'glass' });
  kitShelter(i, { path: out, s: 4850, lateral: -3.7, type: 'canopy' });
  kitBench(i, { path: inn, s: 19850, lateral: -3.55, kind: 'dark' });
  kitBench(i, { path: out, s: 4876, lateral: -3.5, kind: 'green' });
  kitBin(i, { path: out, s: 4888, lateral: -4.3 });
  kitBin(i, { path: inn, s: 19820, lateral: -4.2 });
  kitLamp(i, { path: out, s: 4810, lateral: -4.5 });
  kitLamp(i, { path: out, s: 4900, lateral: -4.5 });
  kitLamp(i, { path: inn, s: 19800, lateral: -4.35 });
  kitLamp(i, { path: inn, s: 19885, lateral: -4.35 });
  stationFront(i);
  bikeShelter(i);
  yellowBars(i);
  warn(i, 4923.2, -4.7);
  warn(i, 4923.2, 8.4);
}

export const station: StationDef = { index: 5, build };
