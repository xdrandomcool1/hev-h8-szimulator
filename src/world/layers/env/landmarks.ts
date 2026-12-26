// Fontos, név szerint ismert épületek a vonal mentén: egyedi tömeg, homlokzat, tető, sávok, feliratok.
// Hely és alaprajz: A (OSM). A homlokzat szintje a `src` mező: B = fotóról (reference/photos), C = becslés, fotóval pontosítandó.
import type { V3 } from '../../../core/mesh.ts';
import { textSign } from '../../../core/signs.ts';
import type { LayerInput } from '../../context.ts';
import type { P2 } from './geo.ts';
import { tbox, tqm } from './tb.ts';
import type { TexName } from './tex.ts';

type Pick = (bay: number, n: number, floor: number, edge: number, len: number) => TexName;
export interface LmStyle { levels: number; fh: number; roof: 'gable' | 'hip' | 'flat'; pitch: number; wall: number; roofTex: TexName; roofHex: number; bay: number; pick: Pick; chimney?: boolean }
export interface LmSign { text: string; w: number; h: number; /** a felirat közepe a földtől, m */ y: number; bg: string; fg: string; /** track: a vágány felőli oldal; long: a leghosszabb; both: mindkettő */ side?: 'track' | 'long' | 'both'; /** hely a falon 0..1 */ at?: number }
export interface Landmark { name: string; src: 'B' | 'C'; s: LmStyle; /** körbefutó színes sávok: alja, teteje (m), szín */ bands?: [number, number, number][]; signs?: LmSign[]; /** középrizalit kupolával (kastély) vagy oromzattal */ centre?: 'dome' | 'pediment' }

const flat = (levels: number, fh: number, wall: number, bay: number, pick: Pick): LmStyle => ({ levels, fh, roof: 'flat', pitch: 0, wall, roofTex: 'flatRoof', roofHex: 0xffffff, bay, pick });
const tiled = (levels: number, fh: number, wall: number, bay: number, pick: Pick, roofHex = 0x8a4634, roof: 'hip' | 'gable' = 'hip', pitch = 0.62): LmStyle => ({ levels, fh, roof, pitch, wall, roofTex: 'tile', roofHex, bay, pick, chimney: true });
const clad: Pick = () => 'clad', shopFront: Pick = (i, _n, f, e) => (f === 0 && e < 3 && i % 3 !== 2 ? 'shop' : 'clad');
const oldWin: Pick = (i, n, f, e) => (f === 0 && e === 0 && i === n >> 1 ? 'door' : 'winOld');
const shopBelow: Pick = (i, _n, f, e) => (f === 0 ? (e < 4 ? 'shop' : 'plaster') : i % 4 === 1 ? 'balcony' : 'win3');

export const LANDMARKS: Record<number, Landmark> = {
  // --- Örs vezér tere
  40657291: { name: 'IKEA', src: 'B', s: flat(2, 5.6, 0x1450a0, 6, clad), bands: [[0, 0.9, 0x5c6168]], signs: [{ text: 'IKEA', w: 17, h: 5, y: 8, bg: '#1450a0', fg: '#ffd400', side: 'both', at: 0.24 }] },
  76136941: { name: 'Árkád', src: 'C', s: flat(3, 5, 0xd9d6cc, 5, (i, _n, f, e) => (f === 0 ? (e < 4 && i % 4 !== 3 ? 'shop' : 'clad') : i % 7 < 2 ? 'curtain' : 'clad')), bands: [[4.7, 5.3, 0x8a9298], [14.6, 15.4, 0xb5312c]], signs: [{ text: 'ÁRKÁD', w: 15, h: 3.2, y: 12.4, bg: '#b5312c', fg: '#ffffff', side: 'both', at: 0.5 }] },
  73220548: { name: 'Zuglói Egészségügyi Szolgálat', src: 'C', s: flat(4, 3.2, 0xe6ddc6, 3, () => 'ribbon'), signs: [{ text: 'Egészségügyi Szolgálat', w: 9, h: 0.9, y: 3.6, bg: '#f2efe6', fg: '#1f5a8c' }] },
  322473096: { name: 'CÉDRUS Vásárcsarnok', src: 'C', s: { ...flat(1, 6.2, 0xe3dccb, 4, shopFront), roof: 'gable', pitch: 0.3, roofTex: 'seam', roofHex: 0x5f7a6a }, signs: [{ text: 'CÉDRUS VÁSÁRCSARNOK', w: 15, h: 1.4, y: 5, bg: '#2c6b45', fg: '#fff', side: 'both' }] },
  // --- Kerepesi út
  3800973: { name: 'Neumann János Informatikai Technikum', src: 'C', s: flat(4, 3.4, 0xe9e5da, 3, (i, _n, f, e) => (f === 0 && e === 0 && (i === 4 || i === 5) ? 'curtain' : 'ribbon')), bands: [[0, 0.8, 0x7d8286], [13.5, 13.95, 0x2b5d8f]], signs: [{ text: 'NEUMANN JÁNOS\nINFORMATIKAI TECHNIKUM', w: 13, h: 2.1, y: 12, bg: '#24527f', fg: '#ffffff', side: 'both', at: 0.3 }] },
  286441729: { name: 'Spar', src: 'C', s: flat(1, 5.4, 0xe8e8e4, 4, shopFront), bands: [[4.6, 5.4, 0xc8202c]], signs: [{ text: 'SPAR', w: 6, h: 1.6, y: 4.3, bg: '#ffffff', fg: '#c8202c', side: 'both' }] },
  787855767: { name: 'Boo Boo Szupermarket', src: 'C', s: flat(1, 4.4, 0xefe3c4, 3.4, shopFront), bands: [[3.5, 4.4, 0xd9822b]], signs: [{ text: 'BOO BOO', w: 5, h: 0.8, y: 3.95, bg: '#d9822b', fg: '#fff' }] },
  209578684: { name: 'Pálvölgyi Digital', src: 'C', s: flat(2, 4, 0xd4d8da, 4, shopFront), signs: [{ text: 'PÁLVÖLGYI', w: 8, h: 1.3, y: 6.4, bg: '#17324f', fg: '#fff' }] },
  // --- Sashalom, Mátyásföld
  335506085: { name: 'Pack-Centrum', src: 'C', s: flat(1, 4.6, 0xdfe2df, 4, shopFront), signs: [{ text: 'PACK-CENTRUM', w: 7, h: 0.9, y: 3.9, bg: '#0f5c9c', fg: '#fff' }] },
  360477762: { name: 'Nagyicce üzletház', src: 'C', s: tiled(2, 3.1, 0xe7d3a4, 3.2, shopBelow), signs: [{ text: 'NAGYICCE ÜZLETHÁZ', w: 6.4, h: 0.6, y: 3.2, bg: '#f4efe0', fg: '#7a2a1c' }] },
  219520374: { name: 'Sashalmi piac', src: 'C', s: { ...flat(1, 4.8, 0xe5dcc6, 3.6, shopFront), roof: 'gable', pitch: 0.32, roofTex: 'seam', roofHex: 0x3f6d55 }, signs: [{ text: 'SASHALMI PIAC', w: 10, h: 1.1, y: 3.9, bg: '#2f6d4a', fg: '#fff', side: 'both' }] },
  174818597: { name: 'Kertvárosi Egészségügyi Szolgálat', src: 'C', s: flat(3, 3.3, 0xeee7d6, 3, () => 'ribbon'), signs: [{ text: 'KERTVÁROSI EGÉSZSÉGÜGYI SZOLGÁLAT', w: 13, h: 0.9, y: 3.5, bg: '#f4f1e8', fg: '#1e6a8c' }] },
  174818629: { name: 'CBA Mátyásföld', src: 'C', s: flat(1, 4.6, 0xe9e6dc, 3.6, shopFront), bands: [[3.7, 4.6, 0xc62a25]], signs: [{ text: 'CBA', w: 4, h: 0.85, y: 4.15, bg: '#c62a25', fg: '#fff' }] },
  22320247: { name: 'Mátyás Központ', src: 'C', s: flat(3, 3.3, 0xcfd6d8, 3.2, (_i, _n, f) => (f === 0 ? 'shop' : 'ribbon')), signs: [{ text: 'MÁTYÁS KÖZPONT', w: 8, h: 0.9, y: 9.4, bg: '#2d4a5e', fg: '#fff' }] },
  314167635: { name: 'Nándi konyhája', src: 'B', s: tiled(1, 3.4, 0xe9d8ae, 3, oldWin, 0x8f4b35, 'hip', 0.7), signs: [{ text: 'NÁNDI KONYHÁJA', w: 4.4, h: 0.55, y: 3, bg: '#6b2f1c', fg: '#ffe9b8' }] },
  // --- Cinkota, Kistarcsa, Kerepes
  602557198: { name: 'Cinkota felvételi épület', src: 'B', s: tiled(1, 4, 0xe9e2cc, 2.9, oldWin, 0x7d4a38, 'hip', 0.72), bands: [[0, 0.7, 0x8f8c84]], signs: [{ text: 'CINKOTA', w: 3.6, h: 0.55, y: 3.45, bg: '#f3efe2', fg: '#1a1a1a', side: 'both' }] },
  602557191: { name: 'Cinkota váróterem', src: 'B', s: tiled(1, 3.6, 0xe9e2cc, 2.9, oldWin, 0x7d4a38, 'gable', 0.6), bands: [[0, 0.6, 0x8f8c84]] },
  90038796: { name: 'Decathlon', src: 'C', s: flat(1, 8, 0xc9ced2, 5, shopFront), bands: [[6.2, 8, 0x3643ba]], signs: [{ text: 'DECATHLON', w: 13, h: 1.7, y: 7.1, bg: '#3643ba', fg: '#fff', side: 'both' }] },
  89979533: { name: 'Next Stop', src: 'C', s: flat(1, 7.4, 0xd8d5cc, 5, shopFront), bands: [[6.4, 7.4, 0x4f565c]], signs: [{ text: 'NEXT STOP', w: 11, h: 1.6, y: 5.6, bg: '#e8a020', fg: '#20242a', side: 'both' }] },
  627324466: { name: 'Kistarcsa Üzletház', src: 'C', s: flat(1, 6.4, 0xe2dcc8, 4.4, shopFront), signs: [{ text: 'KISTARCSA ÜZLETHÁZ', w: 11, h: 1.1, y: 5.2, bg: '#f4efe2', fg: '#8c2f24' }] },
  688696199: { name: 'Oázis üzletház', src: 'C', s: tiled(2, 3, 0xe8c98e, 3.1, shopBelow), signs: [{ text: 'OÁZIS ÜZLETHÁZ', w: 5.4, h: 0.6, y: 3.2, bg: '#2f7a55', fg: '#fff' }] },
  730006803: { name: 'Kistarcsai Tanuszoda', src: 'C', s: { ...flat(1, 6.6, 0xe6e8e6, 3.4, (_i, _n, _f, e) => (e < 2 ? 'curtain' : 'clad')), roof: 'gable', pitch: 0.22, roofTex: 'seam', roofHex: 0x2f6f96 }, signs: [{ text: 'TANUSZODA', w: 6, h: 0.9, y: 5.4, bg: '#2f6f96', fg: '#fff' }] },
  229103290: { name: 'Penny', src: 'C', s: { ...flat(1, 4.6, 0xefe9da, 4.2, shopFront), roof: 'gable', pitch: 0.42, roofTex: 'tile', roofHex: 0x9b3527 }, signs: [{ text: 'PENNY', w: 5, h: 1.3, y: 3.6, bg: '#cd1719', fg: '#ffd500', side: 'both' }] },
  229103014: { name: 'Lidl', src: 'C', s: flat(1, 6, 0xe6e7e4, 4.4, shopFront), bands: [[5, 6, 0x0050aa]], signs: [{ text: 'LIDL', w: 4.6, h: 1.8, y: 4.6, bg: '#0050aa', fg: '#ffe500', side: 'both' }] },
  458160753: { name: 'Aldi', src: 'C', s: flat(1, 5.6, 0xdcdad2, 4.4, shopFront), bands: [[4.8, 5.6, 0x10245c]], signs: [{ text: 'ALDI', w: 3.8, h: 1.7, y: 4.4, bg: '#10245c', fg: '#ff8a1e', side: 'both' }] },
  537202467: { name: 'Vis Vitalis Hotel', src: 'C', s: tiled(3, 3.1, 0xecd6a0, 3, (i, _n, f) => (f === 0 ? 'win3' : i % 2 ? 'balcony' : 'win2'), 0x7c4433), signs: [{ text: 'VIS VITALIS', w: 6, h: 0.9, y: 8.6, bg: '#f5efdd', fg: '#2f6b4a' }] },
  // --- Gödöllő
  107918884: { name: 'Gödöllői Királyi Kastély', src: 'C', s: { levels: 2, fh: 5.2, roof: 'hip', pitch: 1, wall: 0xd9a08c, roofTex: 'tile', roofHex: 0x5f4a40, bay: 3.4, pick: oldWin, chimney: true }, bands: [[0, 0.9, 0xcfc6b4], [5, 5.35, 0xf3ecdc], [9.9, 10.4, 0xf3ecdc]], centre: 'dome' },
  226399961: { name: 'Rézgombos Üzletház', src: 'C', s: tiled(3, 3.2, 0xe5c79a, 3.2, shopBelow, 0x6f4a3c), signs: [{ text: 'RÉZGOMBOS', w: 6, h: 0.8, y: 3.5, bg: '#5a3a22', fg: '#f0c46a' }] },
  3761075: { name: 'Erzsébet Királyné Szálloda', src: 'C', s: tiled(2, 4.3, 0xecd9a2, 3.1, oldWin, 0x7a4433, 'hip', 0.85), bands: [[0, 0.8, 0xb9ae98], [4.1, 4.4, 0xf6efdc]], signs: [{ text: 'ERZSÉBET KIRÁLYNÉ SZÁLLODA', w: 11, h: 0.75, y: 8.1, bg: '#ecd9a2', fg: '#4a2c1a' }], centre: 'pediment' },
  9197056: { name: 'Művészetek Háza', src: 'C', s: flat(3, 3.8, 0xd8cdb8, 4, (i, _n, f, e) => (e < 2 && f < 2 ? 'curtain' : i % 3 ? 'plaster' : 'ribbon')), signs: [{ text: 'MŰVÉSZETEK HÁZA', w: 11, h: 1.1, y: 9.6, bg: '#d8cdb8', fg: '#3a2c20', side: 'both' }] },
  226399597: { name: 'Gödöllő, Városháza', src: 'C', s: tiled(2, 3.9, 0xead9b4, 3, oldWin, 0x7f4534, 'hip', 0.75), bands: [[0, 0.7, 0xaea591]], signs: [{ text: 'VÁROSHÁZA', w: 5, h: 0.7, y: 4, bg: '#f1e7cf', fg: '#3b2b1c' }] },
  226399595: { name: 'Coop Gödöllő', src: 'C', s: flat(2, 4, 0xe4ddd0, 3.6, (_i, _n, f) => (f === 0 ? 'shop' : 'ribbon')), signs: [{ text: 'COOP', w: 4.4, h: 1.1, y: 4.3, bg: '#d6202a', fg: '#fff' }] },
  272760496: { name: 'Gödöllői Városi Piac', src: 'C', s: { ...flat(1, 4.6, 0xe0d6c2, 3.4, shopFront), roof: 'gable', pitch: 0.4, roofTex: 'seam', roofHex: 0x4d6a5a }, signs: [{ text: 'VÁROSI PIAC', w: 6, h: 0.9, y: 3.9, bg: '#3f6d55', fg: '#fff' }] },
  3897212: { name: 'Gödöllői Rendőrkapitányság', src: 'C', s: flat(4, 3.1, 0xdadfe2, 3, () => 'win3'), bands: [[3, 3.5, 0x1d3f7a]], signs: [{ text: 'RENDŐRSÉG', w: 5.4, h: 0.8, y: 3.9, bg: '#1d3f7a', fg: '#fff' }] },
  437880553: { name: 'Palotakert Bútoráruház', src: 'C', s: flat(2, 4, 0xe3dccd, 4, (_i, _n, f) => (f === 0 ? 'shop' : 'clad')), signs: [{ text: 'BÚTORÁRUHÁZ', w: 8, h: 1.2, y: 6.6, bg: '#8a4a2a', fg: '#fff', side: 'both' }] },
  3893678: { name: 'MATE Főépület', src: 'B', s: tiled(3, 4.3, 0xe8dcb4, 3.1, oldWin, 0x7a4a3a, 'hip', 0.8), bands: [[0, 1, 0xb8ae96], [12.4, 12.9, 0xf5eed8]], centre: 'pediment' },
};

/** Sávok, feliratok, középrész. ring: óramutatóval ellentétes; dt: pont távolsága a vágánytól. */
export function landmarkDetail(i: LayerInput, L: Landmark, ring: P2[], base: number, top: number, P: (x: number, y: number, h: number) => V3, dt: (x: number, y: number) => number): void {
  const { b, signs } = i;
  const E = ring.map((p, k) => { const q = ring[(k + 1) % ring.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return { p, q, len, nx: (q[1] - p[1]) / len, ny: -(q[0] - p[0]) / len, d: dt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) }; }).filter((e) => e.len > 0.12);
  b.use('env', [0, 1500], true);
  for (const [y0, y1, hex] of L.bands ?? []) { b.hex(hex); for (const e of E) { const o = 0.07, X = (r: P2, h: number): V3 => P(r[0] + e.nx * o, r[1] + e.ny * o, base + h); tqm(b, 'metal', X(e.p, y0), X(e.q, y0), X(e.q, y1), X(e.p, y1)); } }
  if (!E.length) return; const long = E.reduce((a, e) => (e.len > a.len ? e : a)), near = Math.min(...E.map((e) => e.d)), track = E.filter((e) => e.d < near + 14).reduce((a, e) => (e.len > a.len ? e : a), E.find((e) => e.d === near)!);
  for (const s of L.signs ?? []) for (const e of s.side === 'both' ? (long === track ? [long] : [long, track]) : [s.side === 'long' ? long : track]) {
    const w = Math.min(s.w, e.len * 0.9), h = s.h * (w / s.w), t = Math.max(w / 2 / e.len, Math.min(1 - w / 2 / e.len, s.at ?? 0.5)), v = P(e.p[0] + (e.q[0] - e.p[0]) * t + e.nx * 0.12, e.p[1] + (e.q[1] - e.p[1]) * t + e.ny * 0.12, base + s.y);
    b.at(v[0], v[1], v[2], () => signs.panel(b, `lm-${s.text}`, 0, 0, 0, w, h, textSign(s.text, { bg: s.bg, fg: s.fg, weight: '800' }), { ppm: Math.min(60, 460 / w), range: [0, 1400] }), Math.atan2(e.nx, -e.ny));
  }
  if (!L.centre) return; // rizalit a leghosszabb homlokzat közepén
  const e = long, w = L.centre === 'dome' ? 15 : 13, mx = (e.p[0] + e.q[0]) / 2 + e.nx * 0.9, my = (e.p[1] + e.q[1]) / 2 + e.ny * 0.9, v = P(mx, my, 0), y0 = v[1] + base, H = top - base + 1.4;
  b.use('env', [0, 1e9], true).at(v[0], y0, v[2], () => {
    b.hex(L.s.wall); tbox(b, 'plaster', 0, -0.8, -1.4, w, H + 0.8, 4.6); b.hex(0xf3ecdc); for (let k = 0; k < 4; k++) tbox(b, 'plaster', -w / 2 + 0.9 + (k * (w - 1.8)) / 3, 0, 1, 0.7, H, 0.35); tbox(b, 'plaster', 0, H, -1.4, w + 0.6, 0.45, 5.2);
    b.color(1); for (const fl of [0, 1]) for (const x of [-1, 0, 1]) tqm(b, fl === 0 && x === 0 ? 'dark' : 'glass', [x * (w / 3.4) - 0.75, 1 + fl * L.s.fh, 0.94], [x * (w / 3.4) + 0.75, 1 + fl * L.s.fh, 0.94], [x * (w / 3.4) + 0.75, 3.4 + fl * L.s.fh, 0.94], [x * (w / 3.4) - 0.75, 3.4 + fl * L.s.fh, 0.94]);
    const z = 0.95, hw = w / 2 + 0.3;
    if (L.centre === 'pediment') { b.hex(L.s.wall); tqm(b, 'plaster', [-hw, H + 0.45, z], [hw, H + 0.45, z], [0, H + 3.4, z], [0, H + 3.4, z]); b.hex(L.s.roofHex); tqm(b, 'tile', [-hw, H + 0.45, z], [0, H + 3.4, z], [0, H + 3.4, -6], [-hw, H + 0.45, -6]); tqm(b, 'tile', [0, H + 3.4, z], [hw, H + 0.45, z], [hw, H + 0.45, -6], [0, H + 3.4, -6]); }
    else { // kétlépcsős, ívelt barokk kupola
      b.hex(L.s.roofHex); const R: [number, number][] = [[0, 1], [1.6, 0.94], [3.2, 0.8], [4.6, 0.58], [5.4, 0.34]], c = -1.4, hd = 2.9;
      for (let k = 0; k < R.length - 1; k++) { const [a, p] = R[k], [d, q] = R[k + 1], y = H + 0.45, f = (s: number, u: number, h: number, r: number): V3 => [s * hw * r, y + h, c + u * hd * (0.35 + 0.65 * r)]; tqm(b, 'slate', f(-1, 1, a, p), f(1, 1, a, p), f(1, 1, d, q), f(-1, 1, d, q)); tqm(b, 'slate', f(1, -1, a, p), f(-1, -1, a, p), f(-1, -1, d, q), f(1, -1, d, q)); tqm(b, 'slate', f(1, 1, a, p), f(1, -1, a, p), f(1, -1, d, q), f(1, 1, d, q)); tqm(b, 'slate', f(-1, -1, a, p), f(-1, 1, a, p), f(-1, 1, d, q), f(-1, -1, d, q)); }
      b.hex(0xf3ecdc); tbox(b, 'plaster', 0, H + 5.7, c, 3.4, 1.9, 2.4); b.hex(L.s.roofHex); tbox(b, 'slate', 0, H + 7.6, c, 2.6, 0.9, 1.8);
    }
  }, Math.atan2(e.nx, -e.ny));
}
