// Névtábla, vitrin, váró, pad, kuka, korlát, lámpa.
import type { TrackPath } from '../../core/track.ts';
import { textSign } from '../../core/signs.ts';
import type { StationInput } from '../types.ts';
import { HEV_BLUE, RAIL_H, SIGN_H, SIGN_POLE_H, SIGN_W, TT_H, TT_POLE_H, TT_W } from './dims.ts';
import { type KitPlace, kitPath, place } from './frame.ts';

const NEAR: [number, number] = [0, 180], MID: [number, number] = [0, 280], FAR: [number, number] = [0, 700];

export function kitNameSign(i: StationInput, p: KitPlace & { name?: string }): void {
  const name = p.name ?? i.station.name;
  place(i, p, () => {
    i.b.inst('st_sign', undefined, FAR);
    i.signs.panel(i.b, `hev:${name}`, 0, SIGN_POLE_H, 0.055, SIGN_W - 0.08, SIGN_H - 0.06, textSign(name, { bg: HEV_BLUE, fg: '#fff', weight: '700' }), { double: true, range: FAR, ppm: 180 });
  }, true);
}

export function kitTimetable(i: StationInput, p: KitPlace & { title?: string }): void {
  const title = p.title ?? `${i.station.name}\nmenetrend`;
  place(i, p, () => {
    i.b.inst('st_timetable', undefined, MID);
    i.signs.panel(i.b, `tt:${title}`, 0, TT_POLE_H - TT_H / 2, 0.056, TT_W - 0.08, TT_H - 0.1, textSign(title, { bg: '#f4f1e6', fg: '#1a1a1a', weight: '600', scale: 0.42 }), { range: NEAR, ppm: 220 });
  }, true);
}

export function kitShelter(i: StationInput, p: KitPlace & { type: 'glass' | 'canopy' }): void {
  place(i, p, () => { i.b.inst(p.type === 'glass' ? 'st_shelter_glass' : 'st_shelter_canopy', undefined, [0, 400]); }, true);
}

export function kitBench(i: StationInput, p: KitPlace & { kind?: 'green' | 'dark' }): void {
  place(i, p, () => { i.b.inst(p.kind === 'dark' ? 'st_bench_dark' : 'st_bench_green', undefined, MID); }, true);
}

export function kitBin(i: StationInput, p: KitPlace): void {
  place(i, p, () => { i.b.inst('st_bin', undefined, MID); });
}

export function kitLamp(i: StationInput, p: KitPlace): void {
  place(i, p, () => { i.b.inst('st_lamp', undefined, [0, 500]); }, true);
}

export interface KitRailOpts {
  path?: TrackPath;
  s0: number; s1: number;
  lateral: number;
  kind?: 'green' | 'mesh' | 'palisade';
  height?: number;
  up?: number;
}

/** Korlát a peron külső vagy vágányközi élén, s0→s1. */
/** Kerítés pontosan a két fővágány között (B: a megállófotók többségén látszik). A távolságot a pályából veszi; 3 m-nél szűkebb köznél nem tesz le semmit. */
export function kitMidFence(i: StationInput, s0: number, s1: number, height = 1.15): void {
  const out = i.world.track.out, inn = i.world.track.in, D = 12;
  for (let s = s0; s < s1 - 1; s += D) { const e = Math.min(s1, s + D), p = out.at((s + e) / 2), q = inn.project(p.x, p.y, 12); if (!q || q.dist < 3 || q.dist > 9) continue; kitRailing(i, { path: out, s0: s, s1: e, lateral: q.dist / 2, kind: 'mesh', height, up: 0 }); }
}
export function kitRailing(i: StationInput, o: KitRailOpts): void {
  const path = kitPath(i, o.path), s0 = Math.min(o.s0, o.s1), s1 = Math.max(o.s0, o.s1), h = o.height ?? RAIL_H, kind = o.kind ?? 'green';
  const up = o.up ?? 0.30, step = kind === 'palisade' ? 0.14 : 2.0;
  const { b, chunk } = i;
  const pt = (s: number, y: number): [number, number, number] => {
    const f = path.frame(s, o.lateral, up + y, chunk.ox, chunk.oy, chunk.oh), e = f.elements;
    return [e[12], e[13], e[14]];
  };
  if (kind === 'green') {
    b.use('st_metal', [0, 260], true).hex(0x2f6a38);
    for (let s = s0; s < s1 - 0.05; s += step) b.cyl(pt(s, 0), pt(s, h), 0.025, 0.025, 6);
    b.cyl(pt(s1, 0), pt(s1, h), 0.025, 0.025, 6);
    const n = Math.max(2, Math.round((s1 - s0) / 1.5)), top: [number, number, number][] = [], mid: [number, number, number][] = [];
    for (let k = 0; k <= n; k++) { const s = s0 + ((s1 - s0) * k) / n; top.push(pt(s, h)); mid.push(pt(s, h * 0.52)); }
    b.tube(top, 0.022, 6); b.tube(mid, 0.02, 6);
  } else if (kind === 'palisade') {
    b.use('st_metal', [0, 180], true).hex(0x2a2e30);
    for (let s = s0; s <= s1 + 1e-6; s += 1.8) b.cyl(pt(s, 0), pt(s, h), 0.03, 0.03, 6);
    for (let s = s0; s <= s1 + 1e-6; s += step) b.box(...pt(s, 0), 0.02, h, 0.02);
    const n = Math.max(2, Math.round((s1 - s0) / 1.5)), top: [number, number, number][] = [];
    for (let k = 0; k <= n; k++) top.push(pt(s0 + ((s1 - s0) * k) / n, h));
    b.tube(top, 0.018, 5);
  } else {
    b.use('st_metal', [0, 200], true).hex(0x3a4a38);
    for (let s = s0; s <= s1 + 1e-6; s += 2.2) b.cyl(pt(s, 0), pt(s, h), 0.028, 0.028, 6);
    const n = Math.max(2, Math.round((s1 - s0) / 1.5)), top: [number, number, number][] = [], mid: [number, number, number][] = [];
    for (let k = 0; k <= n; k++) { const s = s0 + ((s1 - s0) * k) / n; top.push(pt(s, h)); mid.push(pt(s, h * 0.5)); }
    b.tube(top, 0.016, 5); b.tube(mid, 0.014, 5);
    b.shadow(false);
    for (let s = s0; s < s1; s += 0.35) b.cyl(pt(s, 0.08), pt(s, h - 0.04), 0.006, 0.006, 4);
  }
}
