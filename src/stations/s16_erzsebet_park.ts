// Megálló 16: Gödöllő, Erzsébet park. Két oldalperon, B-oldali üvegváró, zöld korlát, háló.
// Peronél: OSM A. Berendezés: 2023-as fotók B. Méretek, ahol nincs adat: C.
import type { V2 } from '../core/mesh.ts';
import type { StationDef, StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';
import {
  kitPlatforms, kitNameSign, kitTimetable, kitShelter, kitBench, kitBin, kitLamp, kitRailing, kitMidFence, PLATFORM_H,
} from './kit/index.ts';

type XY = [number, number];
const loc = (x: number, y: number, ox: number, oy: number): V2 => [x - ox, -(y - oy)];

function build(i: StationInput): void {
  const { world, b, chunk, km } = i, path = world.track.out, ox = chunk.ox, oy = chunk.oy, oh = chunk.oh;
  kitMidFence(i, 22555, 22670); // B: fotók
  kitPlatforms(i, { surface: 'asphalt', yellow: true, white: true, tactile: false });

  // A: kifelé bal (ref A, shelter=no). B: kifelé jobb (ref B, shelter=yes). Oldaltáv C a 3 m-es sávból.
  const latA = -3.55, latB = 8.05;
  kitNameSign(i, { path, s: km - 18, lateral: latA, name: 'Gödöllő, Erzsébet park' });
  kitNameSign(i, { path, s: km + 12, lateral: latB, name: 'Gödöllő, Erzsébet park' });
  kitTimetable(i, { path, s: km - 12, lateral: latA });
  kitTimetable(i, { path, s: km + 6, lateral: latB });
  kitShelter(i, { path, s: km + 4, lateral: latB + 0.15, type: 'glass' });
  kitBench(i, { path, s: km - 8, lateral: latB + 0.35, kind: 'green' });
  kitBench(i, { path, s: km + 16, lateral: latB + 0.35, kind: 'green' });
  kitBench(i, { path, s: km - 4, lateral: latA - 0.25, kind: 'green' });
  kitBin(i, { path, s: km + 20, lateral: latB + 0.55 });
  kitBin(i, { path, s: km - 22, lateral: latA - 0.2 });
  for (const s of [km - 48, km - 16, km + 16, km + 48]) {
    kitLamp(i, { path, s, lateral: latA - 0.15 });
    kitLamp(i, { path, s, lateral: latB + 0.2 });
  }
  // B peron út felőli zöld csőkorlát (B: 2023-as fotók)
  kitRailing(i, { path, s0: km - 58, s1: km + 58, lateral: latB + 1.45, kind: 'green', up: PLATFORM_H });
  // A peron park felőli háló (B)
  kitRailing(i, { path, s0: km - 58, s1: km + 58, lateral: latA - 1.45, kind: 'mesh', up: PLATFORM_H });
  const ab = (s: number, lat: number, letter: string) => {
    b.with(path.frame(s, lat, PLATFORM_H, ox, oy, oh), () => {
      i.signs.panel(b, `ep-ab-${letter}`, 0, 2.35, 0.04, 0.38, 0.38, textSign(letter, { bg: '#1f5fae', fg: '#fff', weight: '700' }), { double: true, range: [0, 220] });
    });
  };
  ab(km - 18, latA, 'A');
  ab(km + 12, latB, 'B');

  // H-tábla a B peron Gödöllő felőli végén (B)
  b.with(path.frame(km + 42, latB + 0.7, PLATFORM_H, ox, oy, oh), () => {
    b.use('st_metal', [0, 280], true).hex(0x6a706c).cyl([0, 0, 0], [0, 2.55, 0], 0.035);
    i.signs.panel(b, 'ep-H', 0, 2.55, 0.04, 0.55, 0.55, textSign('H', { bg: '#f4f1e6', fg: '#1a1a1a', weight: '700', border: '#1a1a1a' }), { double: true, range: [0, 280] });
  });

  // fehér névtábla kék kerettel (B: 2017-es fotó „GÖDÖLLŐ ERZSÉBET PARK”)
  b.with(path.frame(km + 52, latA, PLATFORM_H, ox, oy, oh), () => {
    b.use('st_metal', [0, 320], true).hex(0x5a605c).cyl([0, 0, 0], [0, 2.7, 0], 0.04);
    i.signs.panel(b, 'ep-nevtabla', 0, 2.55, 0.05, 2.8, 0.38, textSign('GÖDÖLLŐ ERZSÉBET PARK', { bg: '#f4f1e6', fg: '#1a3f8a', weight: '700', border: '#1a3f8a' }), { double: true, range: [0, 320] });
  });

  // fagyis pavilon: OSM 787663658 (A alaprajz), a perontól északra; magasság C
  const kiosk: XY[] = [[15343.2, 10245.81], [15339.15, 10246.84], [15340.53, 10252.32], [15344.59, 10251.3]];
  const ring = kiosk.map(([x, y]) => loc(x, y, ox, oy));
  const href = path.at(km).h - oh;
  b.use('st_concrete', [0, 400], true).hex(0xd8c8a8).prism(ring, href, href + 2.55, { top: false });
  b.use('st_metal', [0, 400], true).hex(0x8a4030).flat(ring, href + 2.68);
  void world;
}

export const station: StationDef = { index: 16, build };
