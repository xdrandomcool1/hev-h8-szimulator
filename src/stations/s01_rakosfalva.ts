// Megálló 1: Rákosfalva. Két oldalperon, üvegváró, palánk, névtábla. Kit + OSM-élek.
import type { StationDef, StationInput } from './types.ts';
import {
  kitPlatformStrip, kitNameSign, kitTimetable, kitShelter, kitBench, kitBin, kitLamp, kitRailing,
  PLATFORM_H, EDGE_CLEAR,
} from './kit/index.ts';
import { textSign } from '../core/signs.ts';

/** Északi peron: OSM 99059794 a vágány felőli él (A). Átlagos oldaltáv ~1,7 m. */
const N_S0 = 1000, N_S1 = 1143, N_IN = -1.70, N_OUT = -4.75;
/** Déli peron: OSM 99059681 a befelé vágánytól 3,3–4,0 m (A) — külső él. Belső él CLEAR. */
const S_S0 = 23550, S_S1 = 23676, S_IN = -EDGE_CLEAR, S_OUT = -4.15;
/** Gyalogos átjáró (A: OSM km 1029,4). A peron itt megszakad. */
const X_KM = 1029.4, X_GAP = 3.2;

function warn(i: StationInput, km: number, d: number): void {
  i.b.with(i.world.track.out.frame(km, d, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.b.use('st_metal', [0, 240], true).hex(0x6a7074).cyl([0, 0, 0], [0, 2.1, 0], 0.03);
    i.signs.panel(i.b, 'vigyazz-rf', 0, 1.82, 0.03, 0.68, 0.68, textSign('Vigyázz!\nVonat!', { bg: '#f2c200', fg: '#1a1a1a', weight: '700', scale: 0.42 }), { double: true, ppm: 160 });
  });
}

function build(i: StationInput): void {
  const out = i.world.track.out, inn = i.world.track.in;
  const surf = { surface: 'asphalt' as const, yellow: true, white: true, tactile: false, height: PLATFORM_H };

  kitPlatformStrip(i, { path: out, s0: N_S0, s1: X_KM - X_GAP, latInner: N_IN, latOuter: N_OUT, ...surf });
  kitPlatformStrip(i, { path: out, s0: X_KM + X_GAP, s1: N_S1, latInner: N_IN, latOuter: N_OUT, ...surf });
  kitPlatformStrip(i, { path: inn, s0: S_S0, s1: S_S1, latInner: S_IN, latOuter: S_OUT, ...surf });

  kitRailing(i, { path: out, s0: N_S0, s1: X_KM - X_GAP, lateral: N_OUT - 0.08, kind: 'palisade', height: 1.35, up: PLATFORM_H });
  kitRailing(i, { path: out, s0: X_KM + X_GAP, s1: N_S1, lateral: N_OUT - 0.08, kind: 'palisade', height: 1.35, up: PLATFORM_H });
  kitRailing(i, { path: inn, s0: S_S0, s1: S_S1, lateral: S_OUT - 0.08, kind: 'palisade', height: 1.35, up: PLATFORM_H });

  kitNameSign(i, { path: out, s: 1072, lateral: -3.55 });
  kitNameSign(i, { path: inn, s: 23620, lateral: -3.15 });
  kitTimetable(i, { path: out, s: 1078, lateral: -3.7 });
  kitTimetable(i, { path: inn, s: 23612, lateral: -3.25 });

  kitShelter(i, { path: out, s: 1088, lateral: -3.55, type: 'glass' });
  kitShelter(i, { path: inn, s: 23605, lateral: -3.15, type: 'glass' });
  kitBench(i, { path: out, s: 1088, lateral: -3.55, kind: 'green' });
  kitBench(i, { path: inn, s: 23640, lateral: -3.2, kind: 'green' });
  kitBin(i, { path: out, s: 1096, lateral: -4.35 });
  kitBin(i, { path: inn, s: 23595, lateral: -3.85 });
  kitLamp(i, { path: out, s: 1048, lateral: -4.45 });
  kitLamp(i, { path: out, s: 1118, lateral: -4.45 });
  kitLamp(i, { path: inn, s: 23570, lateral: -3.9 });
  kitLamp(i, { path: inn, s: 23650, lateral: -3.9 });

  warn(i, X_KM, N_OUT - 0.4);
  warn(i, X_KM, 8.2);
}

export const station: StationDef = { index: 1, build };
