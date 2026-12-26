// Megálló 3: Sashalom. OSM-oldalperonok, hálós korlát, tarka léckerítés, szolgálati épület.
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

function rainbowFence(i: StationInput, km0: number, km1: number, d: number): void {
  const cols = [0xc43c2c, 0xe07a22, 0xe0c02a, 0x6aaa32, 0x2a8a4a, 0x2a7ab0, 0x2a4a9a, 0x6a3a8a, 0xc43c6a, 0x8a5a32, 0xd8d0c4, 0x3a3a3a];
  const step = 0.18, n = Math.max(2, Math.round((km1 - km0) / step));
  for (let k = 0; k <= n; k++) {
    const km = km0 + ((km1 - km0) * k) / n;
    i.b.with(i.world.track.out.frame(km, d, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
      i.b.use('st_wood', [0, 380], true).hex(cols[k % cols.length]).box(0, 0, 0, 0.04, 1.55, 0.13);
    });
  }
}

function stationHut(i: StationInput, km: number, d: number): void {
  i.b.with(i.world.track.out.frame(km, d, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.b.use('st_concrete', [0, 500], true).hex(0xc5d0b8).box(0, 0, 0, 7.2, 2.7, 3.6);
    i.b.use('roof', [0, 500], true).hex(0x5a5348).box(0, 2.7, 0, 7.6, 0.18, 4.0);
    i.b.use('st_concrete', [0, 400], true).hex(0x8a4030).cyl([2.4, 2.7, -0.6], [2.4, 4.3, -0.6], 0.22, 0.18, 8);
    i.b.use('st_glass_dark', [0, 320], false).box(-1.6, 0.9, 1.82, 1.1, 1.2, 0.06).box(1.4, 0.9, 1.82, 1.1, 1.2, 0.06);
    i.signs.panel(i.b, 'sashalom-hut', 0, 2.35, 1.84, 1.8, 0.38, textSign('Sashalom', { bg: HEV_BLUE, fg: '#fff', weight: '700' }), { ppm: 160 });
  });
}

function build(i: StationInput): void {
  const out = i.world.track.out, inn = i.world.track.in;
  // Peronélek A: OSM 99059635 (kifelé bal) s 3139–3253; 99059788 (befelé bal) in s 21452–21566.
  // Belső él 1,55 m: C, űrszelvény; az OSM-él 2,1–2,8 m, a fotón a vonat közelebb áll.
  kitPlatformStrip(i, { path: out, s0: 3139, s1: 3253, latInner: -1.55, latOuter: -4.55, surface: 'asphalt', yellow: true, white: true });
  kitPlatformStrip(i, { path: inn, s0: 21452, s1: 21566, latInner: -1.55, latOuter: -4.55, surface: 'asphalt', yellow: true, white: true });
  kitRailing(i, { path: out, s0: 3139, s1: 3253, lateral: -4.55, kind: 'mesh', height: 1.25, up: PLATFORM_H });
  kitRailing(i, { path: inn, s0: 21452, s1: 21566, lateral: -4.55, kind: 'mesh', height: 1.25, up: PLATFORM_H });
  // Vágányközi háló, B: Sashalom fotók.
  kitRailing(i, { path: out, s0: 3142, s1: 3250, lateral: 2.22, kind: 'mesh', height: 1.15, up: 0 });
  kitNameSign(i, { path: out, s: 3208, lateral: -3.15 });
  kitNameSign(i, { path: inn, s: 21510, lateral: -3.15 });
  kitTimetable(i, { path: out, s: 3216, lateral: -3.35 });
  kitTimetable(i, { path: inn, s: 21502, lateral: -3.35 });
  kitShelter(i, { path: out, s: 3196, lateral: -3.55, type: 'canopy' });
  kitBench(i, { path: out, s: 3196, lateral: -3.55, kind: 'green' });
  kitBench(i, { path: inn, s: 21520, lateral: -3.4, kind: 'green' });
  kitBin(i, { path: out, s: 3224, lateral: -4.2 });
  kitBin(i, { path: inn, s: 21490, lateral: -4.2 });
  kitLamp(i, { path: out, s: 3160, lateral: -4.35 });
  kitLamp(i, { path: out, s: 3238, lateral: -4.35 });
  kitLamp(i, { path: inn, s: 21470, lateral: -4.35 });
  kitLamp(i, { path: inn, s: 21548, lateral: -4.35 });
  // Tarka kerítés a ház (OSM 362724249) előtt. B: 2023-10-02 fotók. Hossz C.
  rainbowFence(i, 3218, 3254, -8.3);
  // Szolgálati épület a befelé peron mögött. B/C: fotóarány.
  stationHut(i, 3208, 9.4);
  warn(i, 3262, -4.8);
  warn(i, 3262, 8.6);
}

export const station: StationDef = { index: 3, build };
