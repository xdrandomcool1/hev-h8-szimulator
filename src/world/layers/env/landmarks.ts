// Fontos, név szerint ismert épületek a vonal mentén: egyedi tömeg, homlokzat, tető, sávok, feliratok.
// Hely és alaprajz: A (OSM). A homlokzat szintje a `src` mező: B = fotóról (reference/photos), C = becslés, fotóval pontosítandó.
import type { V3 } from '../../../core/mesh.ts';
import { textSign } from '../../../core/signs.ts';
import type { LayerInput } from '../../context.ts';
import type { P2 } from './geo.ts';
import { tbox, tcyl, tqm } from './tb.ts';
import type { TexName } from './tex.ts';

type Pick = (bay: number, n: number, floor: number, edge: number, len: number) => TexName;
export interface LmStyle { levels: number; fh: number; roof: 'gable' | 'hip' | 'flat'; pitch: number; wall: number; roofTex: TexName; roofHex: number; bay: number; pick: Pick; chimney?: boolean }
export interface LmSign { text: string; w: number; h: number; /** a felirat közepe a földtől, m */ y: number; bg: string; fg: string; /** track: a vágány felőli oldal; long: a leghosszabb; both: mindkettő */ side?: 'track' | 'long' | 'both'; /** hely a falon 0..1 */ at?: number }
export interface Landmark { name: string; src: 'B' | 'C'; s: LmStyle; /** körbefutó színes sávok: alja, teteje (m), szín */ bands?: [number, number, number][]; signs?: LmSign[]; /** középrizalit kupolával (kastély), oromzattal, vagy meredek tornyos sarokkal */ centre?: 'dome' | 'pediment' | 'tower'; /** függőleges bordák a homlokzaton: osztás, mélység, szélesség (m), szín */ ribs?: [number, number, number, number]; /** egyedi tömegek (torony, dob, előtető); koordináták: kelet–észak irányú méterek az épület közepétől */ extra?: (k: Kit) => void }
/** rajzolókészlet az egyedi tömegekhez: P(kelet, észak, magasság a földtől) az épület befoglalójának közepétől */
export interface Kit { b: LayerInput['b']; signs: LayerInput['signs']; P: (x: number, y: number, h: number) => V3; ring: P2[]; top: number }

const flat = (levels: number, fh: number, wall: number, bay: number, pick: Pick): LmStyle => ({ levels, fh, roof: 'flat', pitch: 0, wall, roofTex: 'flatRoof', roofHex: 0xffffff, bay, pick });
const tiled = (levels: number, fh: number, wall: number, bay: number, pick: Pick, roofHex = 0x8a4634, roof: 'hip' | 'gable' = 'hip', pitch = 0.62): LmStyle => ({ levels, fh, roof, pitch, wall, roofTex: 'tile', roofHex, bay, pick, chimney: true });
const clad: Pick = () => 'clad', shopFront: Pick = (i, _n, f, e) => (f === 0 && e < 3 && i % 3 !== 2 ? 'shop' : 'clad');
const win3: Pick = () => 'win3', ribbon: Pick = () => 'ribbon';
const oldWin: Pick = (i, n, f, e) => (f === 0 && e === 0 && i === n >> 1 ? 'door' : 'winOld');
const shopBelow: Pick = (i, _n, f, e) => (f === 0 ? (e < 4 ? 'shop' : 'plaster') : i % 4 === 1 ? 'balcony' : 'win3');

type V = [number, number, number];
/** hengeres test: r0 alul, r1 felül, a palást egy textúrával */
const drum = (k: Kit, x: number, y: number, h0: number, h1: number, r0: number, r1: number, t: TexName, hex: number, seg = 40): void => { k.b.hex(hex); for (let i = 0; i < seg; i++) { const a = (i / seg) * 6.2832, c = ((i + 1) / seg) * 6.2832, q = (g: number, r: number, h: number): V3 => k.P(x + Math.cos(g) * r, y + Math.sin(g) * r, h); tqm(k.b, t, q(a, r0, h0), q(c, r0, h0), q(c, r1, h1), q(a, r1, h1), i * ((6.2832 * r0) / seg)); } };
/** vízszintes körlap felül (up) vagy alul */
const disc = (k: Kit, x: number, y: number, h: number, r: number, t: TexName, hex: number, up = true, seg = 40): void => { k.b.hex(hex); for (let i = 0; i < seg; i++) { const a = (i / seg) * 6.2832, c = ((i + 1) / seg) * 6.2832, p = k.P(x + Math.cos(a) * r, y + Math.sin(a) * r, h), q = k.P(x + Math.cos(c) * r, y + Math.sin(c) * r, h), o = k.P(x, y, h); if (up) tqm(k.b, t, p, q, o, o); else tqm(k.b, t, q, p, o, o); } };
/** álló hasáb: közép, félméretek, forgás (rad), alja, teteje */
const block = (k: Kit, x: number, y: number, a: number, w: number, d: number, h0: number, h1: number, t: TexName, hex: number): void => { k.b.hex(hex); const p = k.P(x, y, h0); k.b.at(p[0], p[1], p[2], () => tbox(k.b, t, 0, 0, 0, 2 * w, h1 - h0, 2 * d), a); };
/** gúla vagy csonkagúla tető négyzetes alapon */
const spire = (k: Kit, x: number, y: number, a: number, w: number, d: number, steps: V[], t: TexName, hex: number): void => { k.b.hex(hex); const o = k.P(x, y, 0); k.b.at(o[0], o[1], o[2], () => { for (let i = 0; i < steps.length - 1; i++) { const [h0, s0] = steps[i], [h1, s1] = steps[i + 1], q = (u: number, v: number, h: number, s: number): V3 => [u * w * s, h, v * d * s]; for (const [u0, v0, u1, v1] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) tqm(k.b, t, q(u0, v0, h0, s0), q(u1, v1, h0, s0), q(u1, v1, h1, s1), q(u0, v0, h1, s1)); } }, a); };

/** Árkád: kerek saroktorony az Örs vezér tere felől, üveggyűrűkkel és előreugró tetőkoronggal; keleti szárny sötétkék lemezzel (fotók: arkadbudapest.hu, hvg.hu, totalcar.hu; fülkevideó 0:57) */
function arkad(k: Kit): void {
  const x = -170, y = 4, b = k.b; b.use('env', [0, 2500], true);
  drum(k, x, y, -0.6, 5, 15.2, 15.2, 'shop', 0xffffff, 36); for (let f = 0; f < 4; f++) { const h = 5 + f * 3.7; drum(k, x, y, h, h + 0.9, 16.2, 16.2, 'plaster', 0xd8d0bf); disc(k, x, y, h, 16.2, 'plaster', 0xb0a898, false); drum(k, x, y, h + 0.9, h + 3.7, 15, 15, 'curtain', 0xffffff, 36); }
  drum(k, x, y, 19.8, 20.7, 16.4, 16.4, 'metal', 0x8f9498); disc(k, x, y, 20.7, 16.4, 'flatRoof', 0xffffff); drum(k, x, y, 20.7, 23.4, 9.5, 9.5, 'curtain', 0xffffff, 28); drum(k, x, y, 23.4, 24, 14, 14, 'metal', 0x8a8f94); disc(k, x, y, 23.4, 14, 'metal', 0x9aa0a4, false); disc(k, x, y, 24, 14, 'flatRoof', 0xffffff);
  const v = k.P(x - 9, y + 13.4, 21.8); b.at(v[0], v[1], v[2], () => k.signs.panel(b, 'lm-arkad-torony', 0, 0, 0, 13, 3, textSign('ÁRKÁD', { bg: '#8f9498', fg: '#c2272d', weight: '800' }), { ppm: 34, range: [0, 1800] }), Math.PI - 0.6);
  // keleti szárny: sötétkék burkolat a vágány felőli oldalon, világos lemezmozaikkal
  const r = k.ring, n = r.length; for (let i = 0; i < n; i++) { const p = r[i], q = r[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 20 || (p[0] + q[0]) / 2 < 0 || (p[1] + q[1]) / 2 < 25) continue; const nx = (q[1] - p[1]) / L, ny = -(q[0] - p[0]) / L, X = (t: number, h: number, o = 0.25): V3 => k.P(p[0] + (q[0] - p[0]) * t + nx * o, p[1] + (q[1] - p[1]) * t + ny * o, h); b.hex(0x1c2c4e); tqm(b, 'clad', X(0, 5), X(1, 5), X(1, k.top + 1.5), X(0, k.top + 1.5)); b.hex(0xc9a23c); tqm(b, 'metal', X(0, 4.6, 0.4), X(1, 4.6, 0.4), X(1, 5, 0.4), X(0, 5, 0.4)); b.hex(0xc6d0d8); const m = Math.floor(L / 2.4); for (let c = 0; c < m; c++) for (let f = 0; f < 11; f++) { const z = Math.abs(Math.sin(c * 12.9898 + f * 78.233 + i) * 43758.5453) % 1; if (z > 0.4 || Math.abs(c / m - 0.5) > 0.34) continue; const t0 = c / m, t1 = (c + 0.75) / m, h = 6.2 + f * 0.95; tqm(b, 'metal', X(t0, h, 0.32), X(t1, h, 0.32), X(t1, h + 0.55, 0.32), X(t0, h + 0.55, 0.32)); } }
}
/** Cédrus: kék üveghenger a sarkon, tetőfelirat (fotó: cedrus-piac.hu) */
function cedrus(k: Kit): void { const c = k.ring.reduce((a, p) => (p[1] - p[0] * 0.5 > a[1] - a[0] * 0.5 ? p : a)), x = c[0] * 0.86, y = c[1] * 0.86; k.b.use('env', [0, 1800], true); drum(k, x, y, -0.5, 4.5, 8.6, 8.6, 'shop', 0xffffff, 26); drum(k, x, y, 4.5, 10.8, 9, 9, 'curtain', 0xa9bfe6, 26); drum(k, x, y, 10.8, 11.6, 9.4, 9.4, 'metal', 0x5b6782); disc(k, x, y, 11.6, 9.4, 'flatRoof', 0xffffff); }
/** oszlopos előtető a leghosszabb homlokzat előtt */
function portico(hex: number, h: number, depth: number, step: number): (k: Kit) => void {
  return (k) => { const n = k.ring.length; let e = 0, m = 0; for (let i = 0; i < n; i++) { const p = k.ring[i], q = k.ring[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > m) { m = L; e = i; } } const p = k.ring[e], q = k.ring[(e + 1) % n], a = Math.atan2(q[1] - p[1], q[0] - p[0]), nx = (q[1] - p[1]) / m, ny = -(q[0] - p[0]) / m, at = (t: number, d: number): P2 => [p[0] + (q[0] - p[0]) * t + nx * d, p[1] + (q[1] - p[1]) * t + ny * d]; k.b.use('env', [0, 1500], true); const c = at(0.5, depth / 2); block(k, c[0], c[1], a, m / 2, depth / 2, h, h + 0.9, 'metal', hex); const N = Math.max(2, Math.round(m / step)); for (let i = 0; i <= N; i++) { const z = at(Math.min(0.995, Math.max(0.005, i / N)), depth - 0.35); block(k, z[0], z[1], a, 0.3, 0.3, -0.5, h, 'plaster', hex); } };
}
/** Gödöllői Királyi Kastély: rizalit manzárdkupolával a főépület közepén, a szárnyak végén kis hagymakupolás saroktornyok (fotók: kiralyikastely.hu, csodalatosmagyarorszag.hu; a tornyok helye C) */
function palace(k: Kit): void {
  const x = 71.5, y = 56, a = Math.atan2(40 - 75, 93 - 50); k.b.use('env', [0, 1e9], true); block(k, x, y, a, 8.2, 6.5, -1, 12.6, 'plaster', 0xf4eee2);
  for (const s of [-1, 1]) for (const u of [-1, -0.36, 0.36, 1]) { const ox = u * 7.6, oy = s * 6.65; block(k, x + Math.cos(a) * ox - Math.sin(a) * oy, y + Math.sin(a) * ox + Math.cos(a) * oy, a, 0.45, 0.22, 0, 12.6, 'plaster', 0xfffaf0); }
  const v = k.P(x, y, 0); k.b.at(v[0], v[1], v[2], () => { for (const s of [-1, 1]) for (const c of [-1, 0, 1]) for (const [y0, y1] of [[0.4, 4.2], [5.7, 10.4]]) { k.b.color(1); const w = 1.25, z = s * 6.56, X = c * 5.2; if (s > 0) tqm(k.b, 'glass', [X - w, y0, z], [X + w, y0, z], [X + w, y1, z], [X - w, y1, z]); else tqm(k.b, 'glass', [X + w, y0, z], [X - w, y0, z], [X - w, y1, z], [X + w, y1, z]); } }, a);
  block(k, x, y, a, 8.8, 7.1, 12.6, 13.2, 'plaster', 0xfffaf0); spire(k, x, y, a, 8.4, 6.7, [[13.2, 1, 0], [15.4, 0.97, 0], [17.6, 0.86, 0], [19.4, 0.66, 0], [20.6, 0.42, 0]], 'slate', 0x5c3a32); block(k, x, y, a, 2.4, 2, 20.6, 22.6, 'plaster', 0xf4eee2); spire(k, x, y, a, 2.8, 2.4, [[22.6, 1, 0], [23.5, 0.8, 0], [24.6, 0.3, 0], [27, 0.03, 0]], 'slate', 0x4a302a);
  for (const [tx, ty, r] of [[-10, 60, -0.7], [84, -14, 0.8], [-88, 38, -0.6], [44, -70, 0.8]]) { block(k, tx, ty, r, 4.6, 4.6, -1, 11.6, 'plaster', 0xf4eee2); block(k, tx, ty, r, 5, 5, 11.6, 12, 'plaster', 0xfffaf0); spire(k, tx, ty, r, 4.8, 4.8, [[12, 1, 0], [13.4, 0.96, 0], [15, 0.78, 0], [16.2, 0.44, 0], [17.4, 0.3, 0], [18.8, 0.04, 0]], 'slate', 0x5c3a32); }
}
/** Művészetek Háza: kerek terrakotta dob üveggyűrűn, mögötte a színpad tömbje (fotók: gvkik.hu, jegy.hu) */
function rotunda(k: Kit): void {
  const x = -14, y = 4, b = k.b; b.use('env', [0, 2500], true); drum(k, x, y, 4.4, 4.9, 20.5, 20.5, 'concrete', 0x8f8a80); disc(k, x, y, 4.4, 20.5, 'concrete', 0x7d7a72, false); drum(k, x, y, 4.9, 7.7, 19.4, 20.2, 'curtain', 0xffffff, 48); drum(k, x, y, 7.7, 12.4, 20.8, 19.8, 'clad', 0xc08672, 48); disc(k, x, y, 7.7, 20.8, 'metal', 0x6a4a3e, false); drum(k, x, y, 12.4, 14.6, 19.8, 12.5, 'seam', 0xb57a66, 48); disc(k, x, y, 14.6, 12.5, 'flatRoof', 0xb98a78);
  for (let i = 0; i < 48; i++) { const a = (i / 48) * 6.2832, p = k.P(x + Math.cos(a) * 20.9, y + Math.sin(a) * 20.9, 7.6), q = k.P(x + Math.cos(a) * 19.9, y + Math.sin(a) * 19.9, 12.5), c = k.P(x + Math.cos(a) * 12.5, y + Math.sin(a) * 12.5, 14.7); b.hex(0x9a6350); tcyl(b, 'metal', p, q, 0.14, 0.14, 4); tcyl(b, 'metal', q, c, 0.12, 0.1, 4); }
  block(k, 14, 6, 0.75, 10, 8, 4.4, 17.5, 'concrete', 0xd6ccb8);
}
/** új gödöllői városháza: téglaburkolat, szögletes óratorony, tetőablakok (fotó: magyarepitok.hu, 2024 körül) */
function cityHall(k: Kit): void {
  const a = 0.75, b = k.b; b.use('env', [0, 2500], true); block(k, -4, 6, a, 1.9, 1.5, 6, 16.5, 'brick', 0xe8c4b4); const p = k.P(-4, 6, 14.4); b.at(p[0], p[1], p[2], () => { for (const s of [-1, 1]) k.signs.panel(b, 'lm-ora', 0, 0, s * 1.56, 1.9, 1.9, (c, w, h) => { c.fillStyle = '#d8b0a0'; c.fillRect(0, 0, w, h); c.fillStyle = '#f7f4ec'; c.beginPath(); c.arc(w / 2, h / 2, w * 0.42, 0, 7); c.fill(); c.strokeStyle = '#222'; c.lineWidth = w * 0.035; for (let i = 0; i < 12; i++) { const g = (i * Math.PI) / 6; c.beginPath(); c.moveTo(w / 2 + Math.cos(g) * w * 0.34, h / 2 + Math.sin(g) * w * 0.34); c.lineTo(w / 2 + Math.cos(g) * w * 0.4, h / 2 + Math.sin(g) * w * 0.4); c.stroke(); } c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w * 0.5, h * 0.2); c.moveTo(w / 2, h / 2); c.lineTo(w * 0.7, h * 0.58); c.stroke(); }, { ppm: 80, range: [0, 700], double: true }); }, a);
}

export const LANDMARKS: Record<number, Landmark> = {
  // --- Örs vezér tere
  40657291: { name: 'IKEA', src: 'B', s: flat(2, 5.6, 0x1450a0, 6, clad), bands: [[0, 0.9, 0x5c6168]], signs: [{ text: 'IKEA', w: 17, h: 5, y: 8, bg: '#1450a0', fg: '#ffd400', side: 'both', at: 0.24 }] },
  76136941: { name: 'Árkád', src: 'B', s: flat(3, 5.2, 0xd8d0bf, 5, (i, _n, f, e) => (f === 0 ? (e < 4 && i % 4 !== 3 ? 'shop' : 'plaster') : i % 3 === 1 ? 'curtain' : 'plaster')), bands: [[5.1, 5.35, 0xb9b2a2], [10.3, 10.55, 0xb9b2a2], [15.2, 15.9, 0x8f9498]], signs: [{ text: 'ÁRKÁD', w: 11, h: 2.6, y: 13, bg: '#d8d0bf', fg: '#c2272d', side: 'track', at: 0.35 }], extra: arkad },
  73220548: { name: 'Zuglói Egészségügyi Szolgálat', src: 'B', s: flat(4, 3.3, 0xa8926e, 3, (_i, _n, f) => (f === 0 ? 'curtain' : 'ribbon')), bands: [[0, 0.5, 0x6e6a62], [3.2, 3.7, 0xd9b45a], [13, 13.4, 0x7a6d58]], ribs: [6, 0.25, 0.35, 0x8c7a5e], signs: [{ text: 'SZAKRENDELŐ', w: 6, h: 0.7, y: 3.45, bg: '#d9b45a', fg: '#2a2622' }] },
  322473096: { name: 'CÉDRUS Vásárcsarnok', src: 'B', s: flat(2, 4.7, 0x8f9bb0, 5, (i, _n, f, e) => (f === 0 ? (e < 4 ? 'shop' : 'clad') : i % 2 ? 'curtain' : 'clad')), bands: [[4.4, 4.9, 0x6f7a90], [8.9, 9.4, 0x5b6782]], ribs: [10, 0.5, 0.9, 0xe0b41c], signs: [{ text: 'PIAC', w: 8, h: 2.6, y: 11, bg: '#5b6782', fg: '#d8262c', side: 'both' }], extra: cedrus },
  // --- Kerepesi út
  3800973: { name: 'Neumann János Informatikai Technikum', src: 'B', s: flat(4, 3.35, 0x84402f, 3, (i, _n, f, e) => (f === 0 && e === 0 && (i === 4 || i === 5) ? 'curtain' : 'win3')), bands: [[0, 0.9, 0x6a5a54], [13.2, 13.9, 0x6b2f26]], ribs: [6, 0.4, 0.45, 0x74342a], signs: [{ text: 'NEUMANN JÁNOS INFORMATIKAI TECHNIKUM', w: 15, h: 0.75, y: 3.7, bg: '#6f2a22', fg: '#f2ece0', side: 'both', at: 0.3 }] },
  286441729: { name: 'Spar', src: 'C', s: flat(1, 5.4, 0xe8e8e4, 4, shopFront), bands: [[4.6, 5.4, 0xc8202c]], signs: [{ text: 'SPAR', w: 6, h: 1.6, y: 4.3, bg: '#ffffff', fg: '#c8202c', side: 'both' }] },
  787855767: { name: 'Boo Boo Szupermarket', src: 'C', s: flat(1, 4.4, 0xefe3c4, 3.4, shopFront), bands: [[3.5, 4.4, 0xd9822b]], signs: [{ text: 'BOO BOO', w: 5, h: 0.8, y: 3.95, bg: '#d9822b', fg: '#fff' }] },
  209578684: { name: 'Pálvölgyi Digital', src: 'C', s: flat(2, 4, 0xd4d8da, 4, shopFront), signs: [{ text: 'PÁLVÖLGYI', w: 8, h: 1.3, y: 6.4, bg: '#17324f', fg: '#fff' }] },
  286529394: { name: 'Sárga sarokház üzletekkel', src: 'B', s: { ...tiled(4, 3, 0xe9cf7a, 3, (_i, _n, f, e) => (f === 0 ? (e < 3 ? 'shop' : 'plaster') : 'win2'), 0x8a4634) }, bands: [[0, 3, 0x3f7fae]] },
  // --- Sashalom, Mátyásföld
  // sorrend a fülkevideó 8:54–9:00 képkockái szerint: fehér üzletsor, zöld–sárga falfestményes ház, világoskék ház, fehér ház vörös tetővel
  209578704: { name: 'Mátyásföldi üzletsor, fehér ház', src: 'B', s: tiled(1, 4.1, 0xf0eee8, 3.4, (i, _n, f, e) => (f === 0 && e < 2 ? (i % 4 === 1 ? 'door' : i % 2 ? 'plaster' : 'shop') : 'win2'), 0x8f4b35, 'gable', 0.7), bands: [[0, 0.5, 0xb9b4aa]] },
  1327616171: { name: 'Mátyásföldi üzletsor, kék ház', src: 'B', s: tiled(1, 4.2, 0x8fc6e0, 3, (_i, _n, f, e) => (f === 0 && e < 2 ? 'winOld' : 'win2'), 0x7e4536, 'gable', 0.75), bands: [[0, 0.5, 0x5d8fb0], [3.8, 4.15, 0xf2f2ee]] },
  1327616172: { name: 'Mátyásföldi üzletsor, fehér ház vörös tetővel', src: 'B', s: tiled(1, 4, 0xece9e1, 3, (i, _n, f, e) => (f === 0 && e < 2 && i % 2 ? 'shop' : 'win2'), 0x6f3029, 'gable', 0.85) },
  174757647: { name: 'Spar, Sashalom', src: 'B', s: flat(1, 4.6, 0xece9e4, 4, shopFront), bands: [[3.5, 4.6, 0xb5202a]], signs: [{ text: 'SPAR', w: 5, h: 0.95, y: 4.05, bg: '#b5202a', fg: '#ffffff', side: 'both' }] },
  1327616173: { name: 'Mátyásföldi üzletsor, zöld–sárga ház', src: 'B', s: tiled(1, 4, 0x7fae4a, 3, (i, _n, f, e) => (f === 0 && e < 2 && i % 2 ? 'shop' : 'win2'), 0x8f4b35, 'gable', 0.6), bands: [[3, 3.9, 0xe2c23a]] },
  335506085: { name: 'Pack-Centrum', src: 'C', s: flat(1, 4.6, 0xdfe2df, 4, shopFront), signs: [{ text: 'PACK-CENTRUM', w: 7, h: 0.9, y: 3.9, bg: '#0f5c9c', fg: '#fff' }] },
  360477762: { name: 'Nagyicce üzletház', src: 'C', s: tiled(2, 3.1, 0xe7d3a4, 3.2, shopBelow), signs: [{ text: 'NAGYICCE ÜZLETHÁZ', w: 6.4, h: 0.6, y: 3.2, bg: '#f4efe0', fg: '#7a2a1c' }] },
  219520374: { name: 'Sashalmi piac', src: 'B', s: { ...flat(1, 5, 0xeceae4, 3.2, (i, _n, _f, e) => (e < 2 && i % 2 ? 'curtain' : 'plaster')), roof: 'gable', pitch: 0.2, roofTex: 'seam', roofHex: 0xb9bdbb }, bands: [[0, 0.4, 0x9a9994]], signs: [{ text: 'SASHALMI PIAC', w: 9, h: 1.2, y: 1.4, bg: '#c9c8c3', fg: '#4a4a48', side: 'both' }] },
  174818597: { name: 'Kertvárosi Egészségügyi Szolgálat', src: 'B', s: flat(4, 3.2, 0xb3664f, 3, win3), bands: [[0, 0.7, 0x8f8a82], [3.1, 3.35, 0xe4dfd4], [6.3, 6.55, 0xe4dfd4], [9.5, 9.75, 0xe4dfd4], [12.4, 12.9, 0xe4dfd4]], signs: [{ text: 'SZAKRENDELŐ', w: 6, h: 0.8, y: 3.6, bg: '#f4f1e8', fg: '#1e4a8c' }] },
  174818629: { name: 'CBA Mátyásföld', src: 'C', s: flat(1, 4.6, 0xe9e6dc, 3.6, shopFront), bands: [[3.7, 4.6, 0xc62a25]], signs: [{ text: 'CBA', w: 4, h: 0.85, y: 4.15, bg: '#c62a25', fg: '#fff' }] },
  22320247: { name: 'Mátyás Központ', src: 'C', s: flat(3, 3.3, 0xcfd6d8, 3.2, (_i, _n, f) => (f === 0 ? 'shop' : 'ribbon')), signs: [{ text: 'MÁTYÁS KÖZPONT', w: 8, h: 0.9, y: 9.4, bg: '#2d4a5e', fg: '#fff' }] },
  314167635: { name: 'Nándi konyhája', src: 'B', s: tiled(1, 3.4, 0xe9d8ae, 3, oldWin, 0x8f4b35, 'hip', 0.7), signs: [{ text: 'NÁNDI KONYHÁJA', w: 4.4, h: 0.55, y: 3, bg: '#6b2f1c', fg: '#ffe9b8' }] },
  987436016: { name: 'Mátyásföld, Imre utca váró', src: 'B', s: flat(1, 3.3, 0x8d4f42, 3, (i, _n, _f, e) => (e < 2 ? (i % 2 ? 'shop' : 'brick') : 'brick')), bands: [[2.75, 3.3, 0x2f6148]], signs: [{ text: 'Mátyásföld, Imre utca', w: 5.5, h: 0.5, y: 3.05, bg: '#1f5fae', fg: '#fff' }] },
  // --- Cinkota, Kistarcsa, Kerepes
  602557198: { name: 'Cinkota felvételi épület', src: 'B', s: tiled(1, 4, 0xe9e2cc, 2.9, oldWin, 0x7d4a38, 'hip', 0.72), bands: [[0, 0.7, 0x8f8c84]], signs: [{ text: 'CINKOTA', w: 3.6, h: 0.55, y: 3.45, bg: '#f3efe2', fg: '#1a1a1a', side: 'both' }] },
  602557191: { name: 'Cinkota váróterem', src: 'B', s: tiled(1, 3.6, 0xe9e2cc, 2.9, oldWin, 0x7d4a38, 'gable', 0.6), bands: [[0, 0.6, 0x8f8c84]] },
  90038796: { name: 'Decathlon', src: 'B', s: flat(1, 7.2, 0xcfd1cf, 5, (i, _n, f, e) => (f === 0 && e === 0 && i > 1 && i < 6 ? 'shop' : 'clad')), bands: [[0, 0.6, 0x6d7072], [6.9, 7.2, 0x53585b]], signs: [{ text: 'DECATHLON', w: 14, h: 3, y: 5, bg: '#2a73b8', fg: '#fff', side: 'both' }] },
  89979533: { name: 'Next Stop', src: 'C', s: flat(1, 7.4, 0xd8d5cc, 5, shopFront), bands: [[6.4, 7.4, 0x4f565c]], signs: [{ text: 'NEXT STOP', w: 11, h: 1.6, y: 5.6, bg: '#e8a020', fg: '#20242a', side: 'both' }] },
  627324466: { name: 'Kistarcsa Üzletház', src: 'B', s: flat(1, 6.6, 0x474c52, 4.4, (i, _n, _f, e) => (e < 2 && i % 4 !== 3 ? 'shop' : 'clad')), bands: [[5.7, 6.6, 0xe7e7e4]], signs: [{ text: 'SPAR', w: 6, h: 1.7, y: 4.4, bg: '#c8202c', fg: '#ffffff', at: 0.25 }], extra: portico(0xe7e7e4, 6.1, 3.2, 8.8) },
  688696199: { name: 'Oázis üzletház', src: 'B', s: { ...tiled(1, 3.7, 0xffffff, 3, (i, _n, _f, e) => (e < 2 ? (i % 2 ? 'shop' : 'brick') : i % 2 ? 'brickWin' : 'brick'), 0x7a4f3c, 'hip', 0.95) }, signs: [{ text: 'OÁZIS ÜZLETHÁZ', w: 4.6, h: 0.5, y: 3.2, bg: '#2f7a55', fg: '#fff' }] },
  730006803: { name: 'Kistarcsai Tanuszoda', src: 'C', s: { ...flat(1, 6.6, 0xe6e8e6, 3.4, (_i, _n, _f, e) => (e < 2 ? 'curtain' : 'clad')), roof: 'gable', pitch: 0.22, roofTex: 'seam', roofHex: 0x2f6f96 }, signs: [{ text: 'TANUSZODA', w: 6, h: 0.9, y: 5.4, bg: '#2f6f96', fg: '#fff' }] },
  229103290: { name: 'Penny', src: 'C', s: { ...flat(1, 4.6, 0xefe9da, 4.2, shopFront), roof: 'gable', pitch: 0.42, roofTex: 'tile', roofHex: 0x9b3527 }, signs: [{ text: 'PENNY', w: 5, h: 1.3, y: 3.6, bg: '#cd1719', fg: '#ffd500', side: 'both' }] },
  229103014: { name: 'Lidl', src: 'C', s: flat(1, 6, 0xe6e7e4, 4.4, shopFront), bands: [[5, 6, 0x0050aa]], signs: [{ text: 'LIDL', w: 4.6, h: 1.8, y: 4.6, bg: '#0050aa', fg: '#ffe500', side: 'both' }] },
  458160753: { name: 'Aldi', src: 'C', s: flat(1, 5.6, 0xdcdad2, 4.4, shopFront), bands: [[4.8, 5.6, 0x10245c]], signs: [{ text: 'ALDI', w: 3.8, h: 1.7, y: 4.4, bg: '#10245c', fg: '#ff8a1e', side: 'both' }] },
  537202467: { name: 'Vis Vitalis Hotel', src: 'B', s: { ...tiled(3, 3.1, 0xe3b04a, 3, (i, _n, f) => (f === 0 ? 'win3' : i % 4 === 2 ? 'balcony' : 'win2'), 0x47614c, 'hip', 0.95), roofTex: 'shingle' }, bands: [[0, 0.8, 0xb8a27c], [9.1, 9.35, 0xf2ead4]], signs: [{ text: 'VIS VITALIS HOTEL', w: 7, h: 0.8, y: 8.7, bg: '#e3b04a', fg: '#5a2a1c' }] },
  1454745041: { name: 'Muskátli Garden Virágcenter', src: 'B', s: { ...flat(1, 3.6, 0xe9ecea, 3, () => 'curtain'), roof: 'gable', pitch: 0.18, roofTex: 'seam', roofHex: 0xdfe6e6 } },
  687556139: { name: 'Kerepes, régi raktár', src: 'B', s: { ...tiled(1, 5.4, 0xe6e2d8, 4.6, (i, n) => (i > 0 && i < n - 1 ? 'church' : 'plaster'), 0x7a5a4a, 'gable', 0.55), chimney: false }, bands: [[0, 0.6, 0xb0aaa0], [5.1, 5.4, 0xcfc9bc]] },
  687556140: { name: 'Kerepes, raktár melléképülete', src: 'B', s: { ...tiled(1, 5, 0xe2ddd2, 4.6, (i, n) => (i > 0 && i < n - 1 ? 'church' : 'plaster'), 0x74564a, 'gable', 0.5), chimney: false }, bands: [[0, 0.6, 0xb0aaa0]] },
  1489153898: { name: 'Kerepes, narancs üzletsor', src: 'B', s: { ...tiled(1, 3.6, 0xe08a5c, 3.2, (i, _n, _f, e) => (e < 2 ? (i % 2 ? 'shop' : 'plaster') : 'plaster'), 0x8a4634, 'gable', 0.6) } },
  // --- Gödöllő
  107918884: { name: 'Gödöllői Királyi Kastély', src: 'B', s: { levels: 2, fh: 4.9, roof: 'hip', pitch: 0.95, wall: 0xeee6d8, roofTex: 'tile', roofHex: 0xb0603f, bay: 3.4, pick: oldWin, chimney: true }, bands: [[0, 0.9, 0xcfc6b4], [4.75, 5.05, 0xd9b8a6], [9.3, 9.8, 0xf7f2e8]], extra: palace },
  226399961: { name: 'Rézgombos Üzletház', src: 'B', s: tiled(3, 3.2, 0xe3dfd6, 3.2, (_i, _n, f, e) => (f === 0 ? (e < 4 ? 'shop' : 'plaster') : 'win3'), 0x5d5450, 'hip', 0.55), bands: [[3.1, 3.4, 0xb5afa4]], signs: [{ text: 'RÉZGOMBOS', w: 6, h: 0.8, y: 3.7, bg: '#e3dfd6', fg: '#8a3a4a' }] },
  3761075: { name: 'Erzsébet Királyné Szálloda', src: 'B', s: tiled(2, 4.4, 0xcdbb98, 3.1, oldWin, 0x8b7b6e, 'hip', 0.9), bands: [[0, 0.9, 0xa89c86], [4.3, 4.6, 0xe6dabd], [8.5, 8.9, 0xe6dabd]], signs: [{ text: 'ERZSÉBET KIRÁLYNÉ SZÁLLODA', w: 10, h: 0.6, y: 4.95, bg: '#cdbb98', fg: '#3c2c20' }], centre: 'tower' },
  9197056: { name: 'Művészetek Háza', src: 'B', s: flat(1, 4.6, 0xcfc8ba, 4, (i, _n, _f, e) => (e > 5 && i % 2 ? 'curtain' : 'concrete')), bands: [[4.2, 4.7, 0x5f625f]], signs: [{ text: 'Művészetek Háza\nGödöllő', w: 10, h: 2.2, y: 2.9, bg: '#cfc8ba', fg: '#2a2f38', side: 'both', at: 0.7 }], extra: rotunda },
  226399597: { name: 'Gödöllő, Városháza', src: 'B', s: { ...tiled(2, 3.9, 0xd0a392, 3.6, (i, _n, f) => (f === 0 ? (i % 3 === 2 ? 'plaster' : 'curtain') : i % 3 === 1 ? 'win3' : 'plaster'), 0xb5593a, 'gable', 0.85), chimney: false }, bands: [[3.75, 3.95, 0xb98a78]], extra: cityHall },
  226399595: { name: 'Coop Gödöllő', src: 'C', s: flat(2, 4, 0xe4ddd0, 3.6, (_i, _n, f) => (f === 0 ? 'shop' : 'ribbon')), signs: [{ text: 'COOP', w: 4.4, h: 1.1, y: 4.3, bg: '#d6202a', fg: '#fff' }] },
  272760496: { name: 'Gödöllői Városi Piac', src: 'B', s: { ...flat(1, 4.4, 0xf0ead8, 3.4, (i, _n, _f, e) => (e < 2 && i % 2 ? 'winOld' : 'plaster')), roof: 'gable', pitch: 0.75, roofTex: 'seam', roofHex: 0x5e646a }, signs: [{ text: 'VÁROSI PIAC', w: 4.5, h: 0.6, y: 3.8, bg: '#f0ead8', fg: '#4a4038' }] },
  3897212: { name: 'Gödöllői Rendőrkapitányság', src: 'B', s: flat(3, 3.4, 0xd5d8da, 3, ribbon), bands: [[0, 0.8, 0x8d9092], [9.7, 10.4, 0xe2e4e5]], ribs: [1.5, 0.45, 0.4, 0xe6e8ea], signs: [{ text: 'RENDŐRSÉG', w: 5, h: 0.7, y: 3.7, bg: '#4a4f55', fg: '#ffffff' }] },
  437880553: { name: 'Palotakert Bútoráruház', src: 'B', s: flat(1, 6.2, 0xb9836a, 3.4, (_i, _n, _f, e) => (e < 5 ? 'curtain' : 'plaster')), bands: [[5.4, 6.4, 0x9a6a52]], signs: [{ text: 'BÚTORÁRUHÁZ', w: 8, h: 0.9, y: 5.9, bg: '#9a6a52', fg: '#fff', side: 'both' }] },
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
  if (L.ribs) { const [step, depth, w, hex] = L.ribs; b.use('env', [0, 1500], true).hex(hex); for (const e of E) { const n = Math.round(e.len / step); if (n < 1 || e.len < 4) continue; const ux = (e.q[0] - e.p[0]) / e.len, uy = (e.q[1] - e.p[1]) / e.len; for (let k = 0; k <= n; k++) { const t = Math.max(w / 2, Math.min(e.len - w / 2, (k * e.len) / n)), v = P(e.p[0] + ux * t + e.nx * (depth / 2), e.p[1] + uy * t + e.ny * (depth / 2), base - 0.2); b.at(v[0], v[1], v[2], () => tbox(b, 'plaster', 0, 0, 0, w, top - base + 0.5, depth), Math.atan2(e.nx, -e.ny)); } } }
  if (L.extra) { const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2; L.extra({ b, signs, ring: ring.map((p) => [p[0] - cx, p[1] - cy]), top: top - base, P: (x, y, h) => P(cx + x, cy + y, base + h) }); b.use('env', [0, 1500], true); }
  if (!L.centre) return; // rizalit a leghosszabb homlokzat közepén
  const e = L.centre === 'tower' ? track : long, w = L.centre === 'dome' ? 15 : L.centre === 'tower' ? 11 : 13, mx = (e.p[0] + e.q[0]) / 2 + e.nx * 0.9, my = (e.p[1] + e.q[1]) / 2 + e.ny * 0.9, v = P(mx, my, 0), y0 = v[1] + base, H = top - base + 1.4;
  b.use('env', [0, 1e9], true).at(v[0], y0, v[2], () => {
    b.hex(L.s.wall); tbox(b, 'plaster', 0, -0.8, -1.4, w, H + 0.8, 4.6); b.hex(0xf3ecdc); for (let k = 0; k < 4; k++) tbox(b, 'plaster', -w / 2 + 0.9 + (k * (w - 1.8)) / 3, 0, 1, 0.7, H, 0.35); tbox(b, 'plaster', 0, H, -1.4, w + 0.6, 0.45, 5.2);
    b.color(1); for (const fl of [0, 1]) for (const x of [-1, 0, 1]) tqm(b, fl === 0 && x === 0 ? 'dark' : 'glass', [x * (w / 3.4) - 0.75, 1 + fl * L.s.fh, 0.94], [x * (w / 3.4) + 0.75, 1 + fl * L.s.fh, 0.94], [x * (w / 3.4) + 0.75, 3.4 + fl * L.s.fh, 0.94], [x * (w / 3.4) - 0.75, 3.4 + fl * L.s.fh, 0.94]);
    const z = 0.95, hw = w / 2 + 0.3;
    if (L.centre === 'pediment') { b.hex(L.s.wall); tqm(b, 'plaster', [-hw, H + 0.45, z], [hw, H + 0.45, z], [0, H + 3.4, z], [0, H + 3.4, z]); b.hex(L.s.roofHex); tqm(b, 'tile', [-hw, H + 0.45, z], [0, H + 3.4, z], [0, H + 3.4, -6], [-hw, H + 0.45, -6]); tqm(b, 'tile', [0, H + 3.4, z], [hw, H + 0.45, z], [hw, H + 0.45, -6], [0, H + 3.4, -6]); }
    else if (L.centre === 'tower') { // meredek, tört síkú toronysisak lámpással (fotó: accenthotels, szoba.hu)
      const c = -1.4, hd = 5.4; b.hex(L.s.wall); tbox(b, 'plaster', 0, H + 0.45, c, w * 0.86, 3.2, 8.6); b.color(1); for (const X of [-2.4, 0, 2.4]) tqm(b, 'glass', [X - 0.7, H + 0.9, c + 4.36], [X + 0.7, H + 0.9, c + 4.36], [X + 0.7, H + 3, c + 4.36], [X - 0.7, H + 3, c + 4.36]);
      b.hex(0x7d8790); const R: [number, number][] = [[3.65, 1.04], [4.4, 0.9], [8, 0.46], [9.4, 0.3]]; for (let k = 0; k < R.length - 1; k++) { const [a, p] = R[k], [d, q] = R[k + 1], f = (u: number, v: number, h: number, r: number): V3 => [u * (w / 2) * r, H + h, c + v * hd * 0.86 * r]; for (const [u0, v0, u1, v1] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) tqm(b, 'slate', f(u0, v0, a, p), f(u1, v1, a, p), f(u1, v1, d, q), f(u0, v0, d, q)); }
      b.hex(0xe6dabd); tbox(b, 'plaster', 0, H + 9.4, c, 2.2, 1.5, 2.2); b.hex(0x6c757d); tbox(b, 'slate', 0, H + 10.9, c, 2.6, 0.3, 2.6); tbox(b, 'slate', 0, H + 11.2, c, 1.2, 1.4, 1.2); tbox(b, 'metal', 0, H + 12.6, c, 0.12, 1.8, 0.12);
    }
    else { // kétlépcsős, ívelt barokk kupola
      b.hex(L.s.roofHex); const R: [number, number][] = [[0, 1], [1.6, 0.94], [3.2, 0.8], [4.6, 0.58], [5.4, 0.34]], c = -1.4, hd = 2.9;
      for (let k = 0; k < R.length - 1; k++) { const [a, p] = R[k], [d, q] = R[k + 1], y = H + 0.45, f = (s: number, u: number, h: number, r: number): V3 => [s * hw * r, y + h, c + u * hd * (0.35 + 0.65 * r)]; tqm(b, 'slate', f(-1, 1, a, p), f(1, 1, a, p), f(1, 1, d, q), f(-1, 1, d, q)); tqm(b, 'slate', f(1, -1, a, p), f(-1, -1, a, p), f(-1, -1, d, q), f(1, -1, d, q)); tqm(b, 'slate', f(1, 1, a, p), f(1, -1, a, p), f(1, -1, d, q), f(1, 1, d, q)); tqm(b, 'slate', f(-1, -1, a, p), f(-1, 1, a, p), f(-1, 1, d, q), f(-1, -1, d, q)); }
      b.hex(0xf3ecdc); tbox(b, 'plaster', 0, H + 5.7, c, 3.4, 1.9, 2.4); b.hex(L.s.roofHex); tbox(b, 'slate', 0, H + 7.6, c, 2.6, 0.9, 1.8);
    }
  }, Math.atan2(e.nx, -e.ny));
}
