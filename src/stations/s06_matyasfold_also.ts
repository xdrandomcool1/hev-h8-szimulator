// Megálló 6: Mátyásföld alsó. Eltolt oldalperonok, üveges várók, feszület, B+R.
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

function crucifix(i: StationInput): void {
  // B: 2023-10-04 fotók. Hely C: km 5512, lat +8.6.
  i.b.with(i.world.track.out.frame(5512.4, 8.6, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.b.use('st_concrete', [0, 420], true).hex(0xb8b0a4).box(0, 0, 0, 1.35, 0.55, 1.35);
    i.b.hex(0xc4bcb0).box(0, 0.55, 0, 0.72, 0.55, 0.72);
    i.b.hex(0xc8c0b0).box(0, 1.10, 0, 0.38, 2.85, 0.28);
    i.b.hex(0xc8c0b0).box(0, 2.85, 0, 1.55, 0.26, 0.24);
    i.b.hex(0xd0c8b8).box(0, 1.85, 0.16, 0.18, 0.85, 0.10);
    i.b.hex(0xd0c8b8).box(0, 2.15, 0.16, 0.55, 0.12, 0.08);
    i.b.use('st_metal', [0, 300], true).hex(0x1a1a1a);
    for (const [px, pz] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]] as [number, number][]) i.b.cyl([px, 0, pz], [px, 1.15, pz], 0.03, 0.03, 6);
    i.b.tube([[-1.3, 1.1, -1.3], [1.3, 1.1, -1.3], [1.3, 1.1, 1.3], [-1.3, 1.1, 1.3], [-1.3, 1.1, -1.3]], 0.02, 5, false);
  });
}

function bikeShelter(i: StationInput): void {
  // B+R OSM 13256750211. A
  i.b.with(i.world.track.out.frame(5509.2, 9.4, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.b.use('st_metal', [0, 260], true).hex(0x3a4248);
    for (const x of [-1.8, 1.8]) i.b.cyl([x, 0, -0.9], [x, 2.15, -0.9], 0.038, 0.038, 6).cyl([x, 0, 0.9], [x, 2.15, 0.9], 0.038, 0.038, 6);
    i.b.use('roof', [0, 260], true).hex(0x4a5550).box(0, 2.15, 0, 4.0, 0.08, 2.1);
  });
}

function build(i: StationInput): void {
  const out = i.world.track.out, inn = i.world.track.in;
  // A: OSM 99059691 s 5393–5509; 99059644 in s 19076–19196. Eltolt peronok, B: fotók. Belső él 1,55 m C.
  kitPlatformStrip(i, { path: out, s0: 5393, s1: 5509, latInner: -1.55, latOuter: -4.55, surface: 'asphalt', yellow: true, white: true });
  kitPlatformStrip(i, { path: inn, s0: 19076, s1: 19196, latInner: -1.55, latOuter: -4.55, surface: 'asphalt', yellow: true, white: true });
  kitRailing(i, { path: out, s0: 5393, s1: 5509, lateral: -4.55, kind: 'mesh', height: 1.2, up: PLATFORM_H });
  kitRailing(i, { path: inn, s0: 19076, s1: 19196, lateral: -4.55, kind: 'mesh', height: 1.2, up: PLATFORM_H });
  kitNameSign(i, { path: out, s: 5450, lateral: -3.15 });
  kitNameSign(i, { path: inn, s: 19140, lateral: -3.15 });
  kitTimetable(i, { path: out, s: 5458, lateral: -3.35 });
  kitTimetable(i, { path: inn, s: 19132, lateral: -3.35 });
  kitShelter(i, { path: out, s: 5440, lateral: -3.55, type: 'glass' });
  kitShelter(i, { path: inn, s: 19150, lateral: -3.55, type: 'glass' });
  kitBench(i, { path: out, s: 5440, lateral: -3.55, kind: 'green' });
  kitBench(i, { path: inn, s: 19150, lateral: -3.55, kind: 'green' });
  kitBin(i, { path: out, s: 5470, lateral: -4.2 });
  kitBin(i, { path: inn, s: 19120, lateral: -4.2 });
  kitLamp(i, { path: out, s: 5410, lateral: -4.35 });
  kitLamp(i, { path: out, s: 5490, lateral: -4.35 });
  kitLamp(i, { path: inn, s: 19095, lateral: -4.35 });
  kitLamp(i, { path: inn, s: 19175, lateral: -4.35 });
  crucifix(i);
  bikeShelter(i);
  warn(i, 5509, -4.8);
  warn(i, 5509, 8.6);
  i.b.with(out.frame(5488, 7.6, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.b.use('st_metal', [0, 240], true).hex(0x6a7074).cyl([0, 0, 0], [0, 2.2, 0], 0.03);
    i.signs.panel(i.b, 'zona30-also', 0, 1.95, 0.03, 0.48, 0.48, textSign('30', { bg: '#f4f0e4', fg: '#1a1a1a', weight: '700', border: '#b01010' }), { double: true, ppm: 180 });
  });
}

export const station: StationDef = { index: 6, build };
