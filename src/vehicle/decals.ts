// Feliratatlasz: pályaszám, viszonylat, BKV-szárny, gyári tábla, ajtófeliratok, belső táblák. Helyek: decals.json (a Blender-szkripttel közös).
// Forrás (B): 910, 911, 912, 943, 1000 fotói (2023–2026), gyári tábla: 2017-08-29_BHÉV_1115_builder_plate.jpg.
import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Livery } from '../core/types.ts';
import D from './decals.json' with { type: 'json' };

type G = CanvasRenderingContext2D;
export interface DecalSpec { livery: Livery; /** első M, P (ha ismert), hátsó M pályaszáma */ numbers: [string, string, string]; destination: string }
const HUM = '"Myriad Pro", Frutiger, "Segoe UI", "Lucida Grande", "Noto Sans", "Open Sans", sans-serif', DIN = '"DIN Condensed", "DIN Alternate", Bahnschrift, "Roboto Condensed", "Arial Narrow", sans-serif', HEL = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';
const NAMES = ['Örs vezér tere', 'Rákosfalva', 'Nagyicce', 'Sashalom', 'Mátyásföld, repülőtér', 'Mátyásföld, Imre u.', 'Mátyásföld alsó', 'Cinkota', 'Ilonatelep', 'Kistarcsa, kórház', 'Kistarcsa', 'Zsófialiget', 'Kerepes', 'Szilasliget', 'Mogyoród', 'Szentjakab', 'Gödöllő, Erzsébet park', 'Gödöllő, Szabadság tér', 'Gödöllő, Palotakert', 'Gödöllő'];

/** szöveg a megadott szélességbe és magasságba (h: nagybetűmagasság-közeli betűméret) */
function text(g: G, s: string, x: number, y: number, h: number, maxW: number, font: string, col: string, align: CanvasTextAlign = 'center'): number {
  g.font = font.replace('$', `${h}px`); const w = g.measureText(s).width, k = Math.min(1, maxW / w); g.save(); g.translate(x, y); g.scale(k, 1); g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore(); return w * k;
}
const lines = (g: G, x: number, y: number, w: number, n: number, dy: number, col: string) => { g.fillStyle = col; for (let i = 0; i < n; i++) g.fillRect(x, y + i * dy, w * [1, 0.92, 0.97, 0.6, 0.85, 0.95, 0.45][i % 7], Math.max(1, dy * 0.42)); };

function emblem(g: G, w: number, h: number): void { // BKV-szárny; a 910-es fotó képpontjaiból (x: 498–798, y: 918–1028)
  const X = (v: number) => ((v - 495) / 306) * w, Y = (v: number) => ((v - 914) / 118) * h, ink = '#1f4f3f', fill = '#9ea39b'; g.lineJoin = 'round';
  const half: [number, number][] = [[648, 1028], [648, 1028], [632, 1021], [628, 1010], [602, 1010], [596, 998], [570, 998], [562, 986], [532, 986], [500, 957], [604, 964]];
  const path = () => { g.beginPath(); half.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.arc(X(648), Y(964), X(648) - X(602), Math.PI, 0); [...half].reverse().forEach(([x, y]) => g.lineTo(X(1296 - x), Y(y))); g.closePath(); };
  path(); g.fillStyle = fill; g.fill(); g.strokeStyle = ink; g.lineWidth = 5; g.stroke();
  g.lineWidth = 3; g.beginPath(); for (const s of [1, -1]) { const m = (x: number) => X(648 + s * (x - 648)); g.moveTo(m(515), Y(967)); g.lineTo(m(640), Y(973)); g.moveTo(m(545), Y(986)); g.lineTo(m(640), Y(988)); g.moveTo(m(580), Y(998)); g.lineTo(m(640), Y(999)); } g.stroke();
  g.fillStyle = fill; g.fillRect(X(641), Y(962), X(655) - X(641), Y(1026) - Y(962)); g.strokeRect(X(641), Y(962), X(655) - X(641), Y(1026) - Y(962)); g.beginPath(); g.arc(X(648), Y(946), 4, 0, 7); g.fillStyle = ink; g.fill();
  for (const [c, a] of [['B', -0.72], ['K', 0], ['V', 0.72]] as [string, number][]) { g.save(); g.translate(X(648) + Math.sin(a) * w * 0.108, Y(964) - Math.cos(a) * w * 0.108); g.rotate(a); text(g, c, 0, 0, h * 0.18, 99, `800 $ ${HEL}`, ink); g.restore(); }
  text(g, 'HÉV', X(648), Y(953), h * 0.105, 90, `700 $ ${HEL}`, ink); text(g, '19', X(632), Y(981), h * 0.10, 60, `700 $ ${HEL}`, ink); text(g, '70', X(665), Y(981), h * 0.10, 60, `700 $ ${HEL}`, ink);
}
/** a MÁV-csoport jele: kör, benne két egymásba érő nyílszerű sáv */
function mavMark(g: G, x: number, y: number, r: number, col: string): void {
  g.save(); g.translate(x, y); g.strokeStyle = g.fillStyle = col; g.lineWidth = r * 0.3; g.lineCap = 'butt';
  g.beginPath(); g.arc(0, 0, r * 0.82, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); g.beginPath(); g.arc(0, 0, r * 0.82, Math.PI * 0.12, Math.PI * 0.88); g.stroke();
  g.fillRect(-r * 1.35, -r * 0.42, r * 2.1, r * 0.3); g.fillRect(-r * 0.75, r * 0.12, r * 2.1, r * 0.3); g.beginPath(); g.moveTo(r * 0.7, -r * 0.62); g.lineTo(r * 1.35, -r * 0.27); g.lineTo(r * 0.7, r * 0.04); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-r * 0.7, -r * 0.04); g.lineTo(-r * 1.35, r * 0.27); g.lineTo(-r * 0.7, r * 0.62); g.closePath(); g.fill(); g.restore();
}
function sideBlock(g: G, w: number, h: number, num: string, l: Livery, small = false): void {
  const c = '#dfe6df';
  if (l === 'turquoise') {
    if (num) text(g, num, w * 0.5, h * 0.16, h * (small ? 0.34 : 0.36), w * 0.9, `600 $ ${HUM}`, c);
    const y = h * (num ? 0.42 : 0.3), f = h * (small ? 0.23 : 0.24); const tw = text(g, small ? 'MÁV' : 'HÉV', w * (small ? 0.22 : 0.33), y, f, w * (small ? 0.4 : 0.56), `800 $ ${HUM}`, c); mavMark(g, small ? w * 0.52 : w * 0.36 + tw / 2 + f * 0.75, y, f * 0.42, c); if (small) text(g, 'HÉV', w * 0.80, y, f, w * 0.5, `800 $ ${HUM}`, c);
    if (!small) { const Y = h * 0.66; g.fillStyle = c; g.beginPath(); g.roundRect(w * 0.12, Y - h * 0.04, w * 0.30, h * 0.08, h * 0.02); g.fill(); text(g, 'BKK', w * 0.22, Y + 1, h * 0.06, w * 0.17, `800 $ ${HEL}`, '#17604a'); g.beginPath(); g.arc(w * 0.385, Y, h * 0.05, 0, 7); g.fillStyle = c; g.fill(); g.beginPath(); g.arc(w * 0.385, Y, h * 0.02, 0, 7); g.fillStyle = '#17604a'; g.fill(); ['BUDAPESTI', 'KÖZLEKEDÉSI', 'KÖZPONT'].forEach((s, i) => text(g, s, w * 0.50, Y + (i - 1) * h * 0.036, h * 0.034, w * 0.4, `500 $ ${HEL}`, c, 'left')); g.fillStyle = '#2b7fd0'; g.fillRect(w * 0.16, h * 0.75, h * 0.05, h * 0.045); }
  } else {
    const y = h * (num ? 0.30 : 0.4), f = h * (small ? 0.2 : 0.13); text(g, 'MÁV', w * 0.27, y, f, w * 0.34, `800 $ ${HUM}`, c); mavMark(g, w * 0.5, y, f * 0.42, c); text(g, 'HÉV', w * 0.74, y, f, w * 0.34, `800 $ ${HUM}`, c);
    if (num) text(g, num, w * 0.5, h * 0.55, h * 0.34, w * 0.9, `700 $ ${DIN}`, c);
  }
}
const frontNo = (g: G, w: number, h: number, n: string, l: Livery) => (l === 'turquoise' ? text(g, n, w / 2, h * 0.54, h * 1.18, w * 0.98, `600 $ ${HUM}`, '#17604a') : text(g, n, w / 2, h * 0.60, h * 1.12, w * 0.9, `700 $ ${DIN}`, '#23332c'));
function dest(g: G, w: number, h: number, s: string): void {
  g.fillStyle = '#e9e8e2'; g.fillRect(0, 0, w, h); const f = h * 0.60, y = h * 0.52; g.font = `600 ${f}px ${HUM}`; const tw = Math.min(w * 0.68, g.measureText(s).width), r = h * 0.29, gap = h * 0.13, x0 = (w - (4 * r + 2 * gap + tw)) / 2;
  g.strokeStyle = '#6d7480'; g.lineWidth = h * 0.045; g.beginPath(); g.arc(x0 + r, y, r * 0.92, 0, 7); g.stroke(); text(g, 'H', x0 + r, y + 1, h * 0.36, r * 2, `600 $ ${HUM}`, '#6d7480');
  g.fillStyle = '#d2606c'; g.beginPath(); g.arc(x0 + 3 * r + gap, y, r, 0, 7); g.fill(); text(g, '8', x0 + 3 * r + gap, y + 1, h * 0.42, r * 2, `700 $ ${HUM}`, '#fbf3ee'); text(g, s, x0 + 4 * r + 2 * gap, y, f, w * 0.68, `600 $ ${HUM}`, '#4c525e', 'left');
}
function plate(g: G, w: number, h: number): void {
  g.fillStyle = '#c9ccca'; g.fillRect(0, 0, w, h); g.fillStyle = '#23272a'; g.fillRect(4, 4, w - 8, h - 8); const c = '#d9dbd8';
  g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.arc(w * 0.82, h * 0.22, h * 0.12, 0, 7); g.stroke(); text(g, 'LEW', w * 0.82, h * 0.225, h * 0.12, h * 0.2, `800 $ ${HEL}`, c); g.beginPath(); g.ellipse(w * 0.2, h * 0.22, w * 0.09, h * 0.06, 0, 0, 7); g.stroke(); g.fillStyle = c; g.fillRect(w * 0.42, h * 0.08, w * 0.17, h * 0.07); g.fillRect(w * 0.42, h * 0.2, w * 0.17, h * 0.07);
  ['VEREINIGTER SCHIENENFAHRZEUGBAU', 'DEUTSCHE DEMOKRATISCHE REPUBLIK', '', 'KOMBINAT VEB LOKOMOTIVBAU', 'ELEKTROTECHNISCHE WERKE', '„HANS BEIMLER”', 'STAMMBETRIEB HENNIGSDORF'].forEach((s, i) => s && text(g, s, w / 2, h * (0.44 + i * 0.078), h * 0.075, w * 0.88, `700 $ ${HEL}`, c));
}
const posters = (g: G, w: number, h: number, v: number) => { g.fillStyle = '#b9beb8'; g.fillRect(0, 0, w, h); g.fillStyle = '#f1efe6'; g.fillRect(6, 6, w - 12, h - 12); const c = v ? ['#5a4a8e', '#e6c84a'] : ['#d8563a', '#3f74b8']; g.fillStyle = c[0]; g.fillRect(12, 12, (w - 24) * (v ? 1 : 0.5), h * 0.12); g.fillStyle = c[1]; g.fillRect(12 + (w - 24) * (v ? 0 : 0.5), v ? h * 0.2 : 12, (w - 24) * (v ? 0.62 : 0.5), h * (v ? 0.2 : 0.12)); lines(g, 16, h * 0.46, w - 40, 7, h * 0.06, '#8d8f8a'); if (!v) { g.fillStyle = '#e8c33c'; g.fillRect(16, h * 0.22, w * 0.14, h * 0.18); lines(g, w * 0.26, h * 0.22, w * 0.62, 4, h * 0.05, '#6b6d6a'); } else { g.fillStyle = '#c96a6a'; g.fillRect(w * 0.66, h * 0.2, w * 0.28, h * 0.2); } };

const R = D.r as unknown as Record<string, [number, number, number, number]>;
/** scale: 1 = 2048×1024 (saját vonat), 0,5 = forgalom */
export function drawDecals(s: DecalSpec, scale = 1, into?: CanvasTexture): CanvasTexture {
  const c = (into?.image as HTMLCanvasElement | undefined) ?? document.createElement('canvas'); if (!into) { c.width = D.w * scale; c.height = D.h * scale; }
  const g = c.getContext('2d')!; g.setTransform(scale, 0, 0, scale, 0, 0); g.clearRect(0, 0, D.w, D.h);
  const cell = (k: string, f: (g: G, w: number, h: number) => void) => { const [x, y, w, h] = R[k]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); f(g, w, h); g.restore(); };
  cell('side', (q, w, h) => sideBlock(q, w, h, s.numbers[0], s.livery)); cell('sideC', (q, w, h) => sideBlock(q, w, h, s.numbers[2], s.livery)); cell('sideP', (q, w, h) => sideBlock(q, w, h, s.numbers[1], s.livery, true));
  cell('numF', (q, w, h) => frontNo(q, w, h, s.numbers[0], s.livery)); cell('numFC', (q, w, h) => frontNo(q, w, h, s.numbers[2], s.livery));
  cell('dest', (q, w, h) => dest(q, w, h, s.destination)); cell('emblem', emblem); cell('plate', plate);
  cell('warn', (q, w, h) => ['LE- ÉS FELSZÁLLÁS AZ', 'AJTÓJELZÉS MEGSZÓ-', 'LALÁSA UTÁN', 'TILOS!'].forEach((t, i) => text(q, t, w / 2, h * (0.14 + i * 0.24), h * 0.21, w, `600 $ ${HEL}`, '#d6ddd6')));
  cell('leaf', (q, w, h) => text(q, 'TÁVMŰKÖDTETÉSŰ AJTÓ!', w / 2, h / 2, h * 0.85, w * 0.98, `500 $ ${HEL}`, '#33383f'));
  cell('qr', (q, w, h) => { q.fillStyle = '#e8eaec'; q.fillRect(0, 0, w, h * 0.42); q.fillStyle = '#1c4f9c'; q.fillRect(0, h * 0.42, w, h * 0.58); q.fillStyle = '#1a1c20'; const n = 9; for (let j = 0; j < n * 1.6; j++) for (let i = 0; i < n; i++) if (((i * 7 + j * 13 + i * j) % 5) < 2) q.fillRect(3 + (i * (w - 6)) / n, 3 + (j * (w - 6)) / n, (w - 6) / n, (w - 6) / n); q.fillStyle = '#fff'; q.beginPath(); q.arc(w / 2, h * 0.56, w * 0.32, 0, 7); q.fill(); lines(q, 6, h * 0.74, w - 12, 5, h * 0.045, '#dfe6f2'); });
  cell('red', (q, w, h) => { q.fillStyle = '#c8322a'; q.fillRect(0, 0, w, h); q.fillStyle = '#f3e9e4'; q.fillRect(4, 4, h - 8, h - 8); lines(q, h + 4, 8, w - h - 10, 3, h * 0.27, '#f6dcd6'); });
  cell('sig', (q, w, h) => { q.fillStyle = '#e4e6e2'; q.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { q.fillStyle = '#2c3034'; q.fillRect(5, h * (0.04 + i * 0.245), w - 10, h * 0.03); q.save(); q.translate(w / 2, h * (0.15 + i * 0.245)); q.rotate(-Math.PI / 2); text(q, ['AJTÓ', 'FÉK 1', 'FÉK 2', 'RÖGZ.'][i], 0, 0, w * 0.42, h * 0.2, `700 $ ${HEL}`, '#2c3034'); q.restore(); } });
  cell('jack', (q, w, h) => { q.strokeStyle = q.fillStyle = '#d6ddd6'; q.lineWidth = 3; q.beginPath(); q.moveTo(w * 0.2, h / 2); q.lineTo(w * 0.8, h / 2); q.stroke(); text(q, '1', w * 0.1, h / 2, h * 0.8, 40, `600 $ ${HEL}`, '#d6ddd6'); text(q, '2', w * 0.9, h / 2, h * 0.8, 40, `600 $ ${HEL}`, '#d6ddd6'); });
  cell('icons', (q, w, h) => { q.strokeStyle = '#1f4f3f'; q.lineWidth = 5; for (const y of [0.25, 0.75]) { q.beginPath(); q.ellipse(w / 2, h * y, w * 0.4, h * 0.21, 0, 0, 7); q.stroke(); } q.lineWidth = 6; q.beginPath(); q.arc(w * 0.46, h * 0.12, 5, 0, 7); q.moveTo(w * 0.46, h * 0.17); q.lineTo(w * 0.46, h * 0.28); q.lineTo(w * 0.62, h * 0.28); q.lineTo(w * 0.68, h * 0.36); q.stroke(); q.beginPath(); q.arc(w * 0.44, h * 0.30, w * 0.15, 0.3, 4.6); q.stroke(); for (const x of [0.33, 0.67]) { q.beginPath(); q.arc(w * x, h * 0.78, w * 0.13, 0, 7); q.stroke(); } q.beginPath(); q.moveTo(w * 0.33, h * 0.78); q.lineTo(w * 0.45, h * 0.68); q.lineTo(w * 0.62, h * 0.68); q.lineTo(w * 0.67, h * 0.78); q.moveTo(w * 0.45, h * 0.68); q.lineTo(w * 0.52, h * 0.78); q.lineTo(w * 0.62, h * 0.68); q.stroke(); });
  cell('posterA', (q, w, h) => posters(q, w, h, 0)); cell('posterB', (q, w, h) => posters(q, w, h, 1));
  cell('nosmoke', (q, w, h) => { q.fillStyle = '#eeece4'; q.fillRect(0, 0, w, h); q.fillStyle = '#26282a'; q.fillRect(w * 0.26, h * 0.31, w * 0.4, h * 0.04); q.strokeStyle = '#cf3a2c'; q.lineWidth = 9; q.beginPath(); q.arc(w / 2, h * 0.33, w * 0.3, 0, 7); q.moveTo(w * 0.29, h * 0.22); q.lineTo(w * 0.71, h * 0.44); q.stroke(); text(q, 'TILOS', w / 2, h * 0.62, h * 0.07, w * 0.9, `700 $ ${HEL}`, '#4c4e50'); text(q, 'A DOHÁNYZÁS!', w / 2, h * 0.70, h * 0.06, w * 0.86, `700 $ ${HEL}`, '#4c4e50'); lines(q, w * 0.16, h * 0.79, w * 0.68, 4, h * 0.04, '#a5a7a4'); });
  cell('strip', (q, w, h) => { q.fillStyle = '#eceae2'; q.fillRect(0, 0, w, h); q.fillStyle = '#d2606c'; q.fillRect(0, 0, 60, h); text(q, 'H8', 30, h / 2, 34, 52, `700 $ ${HEL}`, '#fff'); q.fillStyle = '#c8566a'; q.fillRect(76, h * 0.80, w - 100, 6); NAMES.forEach((n, i) => { const x = 82 + (i * (w - 190)) / 19; q.fillStyle = '#fff'; q.strokeStyle = '#8a2c40'; q.lineWidth = 2; q.beginPath(); q.arc(x, h * 0.80 + 3, 5, 0, 7); q.fill(); q.stroke(); q.save(); q.translate(x + 2, h * 0.68); q.rotate(-0.62); text(q, n, 0, 0, 13, 112, `600 $ ${HEL}`, '#33363a', 'left'); q.restore(); }); });
  cell('pict', (q, w, h) => { q.fillStyle = '#1d5fae'; q.fillRect(0, 0, w, h * 0.47); q.fillStyle = '#fff'; q.beginPath(); q.arc(w / 2, h * 0.17, w * 0.36, 0, 7); q.fill(); q.fillStyle = '#1d5fae'; q.fillRect(w * 0.34, h * 0.12, w * 0.32, h * 0.12); q.beginPath(); q.moveTo(w * 0.42, h * 0.07); q.lineTo(w * 0.58, h * 0.07); q.lineTo(w * 0.5, h * 0.105); q.fill(); lines(q, 14, h * 0.34, w - 28, 3, h * 0.035, '#dfe8f5'); q.fillStyle = '#e8c21e'; q.fillRect(0, h * 0.5, w, h * 0.5); q.fillStyle = '#f2ecd2'; q.beginPath(); q.arc(w / 2, h * 0.65, w * 0.38, 0, 7); q.fill(); q.fillStyle = '#1b1b1a'; q.fillRect(w * 0.40, h * 0.61, w * 0.2, h * 0.11); q.fillRect(w * 0.45, h * 0.56, w * 0.1, h * 0.06); lines(q, 14, h * 0.82, w - 28, 4, h * 0.035, '#4a420f'); });
  cell('frame', (q, w, h) => { q.fillStyle = '#c2c6c2'; q.fillRect(0, 0, w, h); q.fillStyle = '#e9efc9'; q.fillRect(8, 8, w - 16, h - 16); q.fillStyle = '#7fae3a'; q.fillRect(8, 8, w - 16, h * 0.14); q.fillStyle = '#3f6e5a'; q.fillRect(16, h * 0.24, w - 32, h * 0.30); lines(q, 18, h * 0.60, w - 36, 8, h * 0.042, '#7a8068'); });
  cell('bin', (q, w, h) => { q.fillStyle = '#e8ebf0'; q.fillRect(0, 0, w, h); q.fillStyle = '#1d5fae'; q.beginPath(); q.arc(w / 2, h * 0.36, w * 0.36, 0, 7); q.fill(); q.fillStyle = '#fff'; q.fillRect(w * 0.36, h * 0.28, w * 0.28, h * 0.22); q.fillRect(w * 0.32, h * 0.23, w * 0.36, h * 0.03); lines(q, 14, h * 0.72, w - 28, 4, h * 0.06, '#1d5fae'); });
  cell('exit', (q, w, h) => { q.fillStyle = '#3f4244'; q.fillRect(0, 0, w, h); q.fillStyle = '#c9ccc8'; for (let i = 0; i < 9; i++) if (i % 4 !== 1) q.fillRect(6 + (i % 3) * 18, 6 + Math.floor(i / 3) * 18, 14, 14); });
  cell('door', (q, w, h) => { q.fillStyle = '#c8322a'; q.fillRect(0, 0, w, h); }); cell('tiny', (q, w, h) => { q.fillStyle = '#8d9490'; q.fillRect(0, 0, w, h); lines(q, 6, 6, w - 12, 4, 8, '#3c4442'); });
  if (into) { into.needsUpdate = true; return into; }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}
