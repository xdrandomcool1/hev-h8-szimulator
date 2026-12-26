// Lombatlasz: levélfürtök, fű, gyom, kerítéspanelek, kéreg. Futtatás: node tools/tex/env_leaves.ts
// Kimenet: public/tex/terrain/leaf.webp (2048², 4×4 cella, alfával). SVG-ből rajzolt, fotó nincs benne.
import sharp from 'sharp';
import { rng } from '../../src/core/rng.ts';
const C = 512;
const col = (h: number, s: number, l: number) => `hsl(${h.toFixed(0)},${s.toFixed(0)}%,${l.toFixed(0)}%)`;
const SH: Record<string, (s: number) => string> = {
  oval: (s) => `M0 0C${s * 0.34} ${-s * 0.2} ${s * 0.36} ${-s * 0.72} 0 ${-s}C${-s * 0.36} ${-s * 0.72} ${-s * 0.34} ${-s * 0.2} 0 0Z`,
  round: (s) => `M0 0C${s * 0.6} ${-s * 0.05} ${s * 0.62} ${-s * 0.62} 0 ${-s}C${-s * 0.62} ${-s * 0.62} ${-s * 0.6} ${-s * 0.05} 0 0Z`,
  oak: (s) => { const p = [[0.1, -0.12], [0.24, -0.2], [0.17, -0.32], [0.36, -0.42], [0.24, -0.54], [0.4, -0.66], [0.24, -0.76], [0.24, -0.9], [0, -1]], a = p.map(([x, y]) => `${x * s} ${y * s}`), b = p.slice(0, -1).reverse().map(([x, y]) => `${-x * s} ${y * s}`); return `M0 0L${a.join('L')}L${b.join('L')}Z`; },
  maple: (s) => { const p = [[0.12, -0.14], [0.46, -0.1], [0.36, -0.26], [0.62, -0.44], [0.4, -0.5], [0.42, -0.66], [0.2, -0.62], [0.16, -0.76], [0, -1]], a = p.map(([x, y]) => `${x * s} ${y * s}`), b = p.slice(0, -1).reverse().map(([x, y]) => `${-x * s} ${y * s}`); return `M0 0L${a.join('L')}L${b.join('L')}Z`; },
};
interface Sp { shape: string; size: number; n: number; hue: [number, number]; sat: [number, number]; lit: [number, number]; pinnate?: number; palm?: number; fill: number }
/** Levélfürt: ágacskákon ülő levelek, hátulról előre, a hátsók sötétebbek */
function cluster(seed: number, sp: Sp): string {
  const r = rng(seed), out: string[] = [], tw: string[] = [], N = sp.n;
  const twigs = Array.from({ length: 17 }, (_, i) => { const a = -Math.PI / 2 + (i / 16 - 0.5) * 6 + (r() - 0.5) * 0.3, L = (150 + r() * 80) * sp.fill; return { a, L, b: (r() - 0.5) * 0.9 }; });
  const at = (t: (typeof twigs)[0], u: number): [number, number] => { const a = t.a + t.b * u; return [256 + Math.cos(a) * t.L * u, 268 + Math.sin(a) * t.L * u]; };
  for (const t of twigs) { const P = Array.from({ length: 9 }, (_, i) => at(t, i / 8).map((v) => v.toFixed(1)).join(' ')); tw.push(`<path d="M${P.join('L')}" fill="none" stroke="#5a4a36" stroke-width="3"/>`); }
  for (let i = 0; i < N; i++) {
    const z = i / N, t = twigs[Math.floor(r() * twigs.length)], u = 0.12 + r() * 0.9, [x, y] = at(t, u), a = t.a + t.b * u + (r() < 0.5 ? 1 : -1) * (0.4 + r() * 0.9), s = sp.size * (0.7 + r() * 0.5);
    const h = sp.hue[0] + r() * (sp.hue[1] - sp.hue[0]), sa = sp.sat[0] + r() * (sp.sat[1] - sp.sat[0]), l = (sp.lit[0] + r() * (sp.lit[1] - sp.lit[0])) * (0.5 + z * 0.62), sq = 0.45 + r() * 0.55;
    const leaf = (X: number, Y: number, A: number, S: number, q = sq) => `<g transform="translate(${X.toFixed(1)} ${Y.toFixed(1)}) rotate(${((A * 180) / Math.PI + 90).toFixed(0)}) scale(${q.toFixed(2)} 1)"><path d="${SH[sp.shape](S)}" fill="${col(h + (r() - 0.5) * 8, sa, l * (0.9 + r() * 0.2))}"/><path d="M0 0L0 ${-S * 0.9}" stroke="${col(h, sa * 0.7, l * 1.25)}" stroke-width="${(S * 0.035).toFixed(1)}"/></g>`;
    if (sp.pinnate) { const L = s * 4.2, k = sp.pinnate, c = Math.cos(a), si = Math.sin(a), g: string[] = []; for (let j = 1; j <= k; j++) { const q = (j / k) * L; g.push(leaf(x + c * q, y + si * q, a + 1.25, s, 0.9), leaf(x + c * q, y + si * q, a - 1.25, s, 0.9)); } g.push(leaf(x + c * L, y + si * L, a, s, 0.9)); out.push(g.join('')); } else if (sp.palm) for (let j = 0; j < sp.palm; j++) out.push(leaf(x, y, a + (j / (sp.palm - 1) - 0.5) * 3.4, s * (1 - Math.abs(j / (sp.palm - 1) - 0.5) * 0.7), 0.8)); else out.push(leaf(x, y, a, s));
  }
  return tw.join('') + out.join('');
}
function needles(seed: number): string { const r = rng(seed), o: string[] = []; const br = (x: number, y: number, a: number, L: number, d: number) => { const n = Math.floor(L / 3.2); for (let i = 0; i <= n; i++) { const t = i / n, px = x + Math.cos(a) * L * t, py = y + Math.sin(a) * L * t + t * t * L * 0.12; for (const s of [-1, 1]) { const na = a + s * (0.75 + r() * 0.35), nl = 15 * (1 - t * 0.4) + r() * 5; o.push(`<path d="M${px.toFixed(1)} ${py.toFixed(1)}l${(Math.cos(na) * nl).toFixed(1)} ${(Math.sin(na) * nl).toFixed(1)}" stroke="${col(95 + r() * 45, 24 + r() * 14, 15 + r() * 17 + d * 3)}" stroke-width="2.6"/>`); } if (d < 2 && i > 1 && i % (d ? 9 : 7) === 0) { br(px, py, a + 0.7 + r() * 0.2, L * (1 - t) * 0.62 + 16, d + 1); br(px, py, a - 0.7 - r() * 0.2, L * (1 - t) * 0.62 + 16, d + 1); } } o.push(`<path d="M${x} ${y}L${x + Math.cos(a) * L} ${y + Math.sin(a) * L}" stroke="#5a4630" stroke-width="${4 - d}"/>`); }; br(18, 236, 0, 470, 0); return o.join(''); }
function grass(seed: number, n: number, hue: [number, number], sat: [number, number], lit: [number, number], hMin: number, hMax: number, seeds = 0): string { const r = rng(seed), o: string[] = []; for (let i = 0; i < n; i++) { const z = i / n, x = 36 + r() * 440, H = (hMin + r() * (hMax - hMin)) * (1 - Math.abs(x - 256) / 520), b = (r() - 0.5) * H * 0.9, w = 3 + r() * 4, c = col(hue[0] + r() * (hue[1] - hue[0]), sat[0] + r() * (sat[1] - sat[0]), (lit[0] + r() * (lit[1] - lit[0])) * (0.55 + z * 0.5)); o.push(`<path d="M${x} 514Q${x + b * 0.2} ${514 - H * 0.6} ${x + b} ${514 - H}Q${x + b * 0.2 + w} ${514 - H * 0.55} ${x + w} 514Z" fill="${c}"/>`); if (r() < seeds) for (let k = 0; k < 9; k++) o.push(`<ellipse cx="${x + b + (r() - 0.5) * 12}" cy="${514 - H + k * 8 - 10}" rx="4" ry="7" fill="${col(40, 34, 46 + r() * 18)}"/>`); } return o.join(''); }
const weeds = (s: number) => { const r = rng(s), o = [grass(s, 160, [60, 95], [26, 44], [24, 44], 90, 300, 0.1)]; for (let i = 0; i < 26; i++) { const x = 60 + r() * 390, H = 230 + r() * 250, b = (r() - 0.5) * 90; o.push(`<path d="M${x} 514Q${x} ${514 - H * 0.5} ${x + b} ${514 - H}" stroke="${col(60 + r() * 30, 30, 30)}" stroke-width="4" fill="none"/>`); for (let k = 0; k < 22; k++) { const t = 0.2 + r() * 0.8, px = x + b * t * t, py = 514 - H * t, a = r() * 360, S = 24 * (1.2 - t * 0.6); o.push(`<g transform="translate(${px} ${py}) rotate(${a})"><path d="${SH.oval(S)}" fill="${col(64 + r() * 36, 30 + r() * 16, 24 + r() * 22)}"/></g>`); } if (r() < 0.45) for (let k = 0; k < 40; k++) o.push(`<circle cx="${x + b + (r() - 0.5) * 60}" cy="${514 - H + (r() - 0.5) * 60}" r="${3 + r() * 3}" fill="${r() < 0.6 ? col(48, 62, 52) : col(40, 20, 66)}"/>`); } return o.join(''); };
const hedgeWall = (s: number) => { const r = rng(s), o: string[] = ['<rect x="10" y="60" width="492" height="452" fill="#1f2a14"/>']; for (let i = 0; i < 2600; i++) { const z = i / 2600, x = r() * 512, top = 34 + 22 * Math.sin(x * 0.03 + s) + r() * 18, y = top + r() * (520 - top); o.push(`<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${(r() * 360).toFixed(0)})"><path d="${SH.oval(20 + r() * 12)}" fill="${col(78 + r() * 30, 30 + r() * 18, (16 + r() * 22) * (0.5 + z * 0.8))}"/></g>`); } return o.join(''); };
const chain = () => { const o: string[] = []; for (let i = -26; i < 26; i++) for (const s of [1, -1]) o.push(`<path d="M${i * 21.3} ${s > 0 ? 0 : 512}l512 ${s * 512}" stroke="#8b948d" stroke-width="2.6"/>`); o.push('<path d="M0 6H512M0 256H512M0 506H512" stroke="#7d857f" stroke-width="4"/><path d="M4 0V512" stroke="#4d6b56" stroke-width="13"/>'); return o.join(''); };
const railing = () => { const o: string[] = []; for (let i = 0; i < 20; i++) o.push(`<rect x="${6 + i * 25.6}" y="20" width="9" height="470" fill="${i % 2 ? '#54705c' : '#4c6653'}"/>`); o.push('<rect x="0" y="70" width="512" height="17" fill="#5b7763"/><rect x="0" y="410" width="512" height="17" fill="#5b7763"/><rect x="0" y="0" width="22" height="512" fill="#466050"/>'); return o.join(''); };
const picket = () => { const r = rng(8), o: string[] = ['<rect x="0" y="120" width="512" height="26" fill="#5d4630"/><rect x="0" y="380" width="512" height="26" fill="#5d4630"/>']; for (let i = 0; i < 16; i++) { const l = 26 + r() * 10; o.push(`<path d="M${i * 32 + 3} 512V46l12 -18l12 18V512Z" fill="${col(26, 34, l)}"/>`); } return o.join(''); };
const vine = (s: number) => cluster(s, { shape: 'maple', size: 46, n: 330, hue: [74, 104], sat: [30, 46], lit: [22, 40], fill: 1.12 });
const cells: string[] = [
  cluster(1, { shape: 'oval', size: 19, n: 105, hue: [72, 96], sat: [34, 52], lit: [29, 46], pinnate: 5, fill: 0.86 }), // 0 akác
  cluster(2, { shape: 'oak', size: 52, n: 340, hue: [74, 98], sat: [32, 48], lit: [23, 39], fill: 1 }), // 1 tölgy
  cluster(3, { shape: 'round', size: 36, n: 430, hue: [66, 92], sat: [28, 44], lit: [30, 48], fill: 1.05 }), // 2 nyár
  cluster(4, { shape: 'maple', size: 56, n: 260, hue: [66, 98], sat: [34, 52], lit: [25, 43], fill: 1 }), // 3 juhar, platán
  needles(5), // 4 fenyőág
  cluster(6, { shape: 'oval', size: 30, n: 520, hue: [70, 100], sat: [28, 46], lit: [21, 39], fill: 1.05 }), // 5 bokor
  cluster(7, { shape: 'oval', size: 66, n: 62, hue: [24, 62], sat: [32, 50], lit: [26, 42], palm: 5, fill: 0.9 }), // 6 vadgesztenye, barnuló
  weeds(8), // 7 gyom
  grass(9, 520, [66, 96], [30, 48], [26, 46], 90, 330), // 8 zöld fűcsomó
  grass(10, 460, [38, 62], [26, 42], [40, 64], 120, 400, 0.12), // 9 száraz fűcsomó
  hedgeWall(11), // 10 sövény, borostyán
  chain(), // 11 drótfonat (egy mező)
  railing(), // 12 zöld pálcás korlát (egy mező)
  picket(), // 13 léckerítés
  vine(14), // 14 folyondár, bozót
  '<rect width="512" height="512" fill="#5a4c3c"/>', // 15 kéreg (alább kódból)
];
const img = Buffer.alloc(2048 * 2048 * 4);
for (let i = 0; i < 16; i++) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512">${cells[i]}</svg>`;
  const raw = await sharp(Buffer.from(svg)).resize(C, C).ensureAlpha().raw().toBuffer(), r = rng(99);
  if (i === 15) for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const k = (y * C + x) * 4, w = Math.sin(x * 0.1963 + 1.6 * Math.sin(y * 0.0368 + Math.sin(x * 0.0245) * 2)) * 0.5 + 0.5, g = Math.sin(x * 0.4418 + Math.sin(y * 0.0736) * 1.3) * 0.5 + 0.5, q = 0.5 + 0.42 * w + 0.16 * g + r() * 0.14; raw[k] = 122 * q; raw[k + 1] = 104 * q; raw[k + 2] = 84 * q; }
  // átlátszó képpontok színe: a legközelebbi látható környezet átlaga (nincs sötét szegély)
  let R = 0, G = 0, B = 0, A = 0; for (let k = 0; k < raw.length; k += 4) { const a = raw[k + 3]; R += raw[k] * a; G += raw[k + 1] * a; B += raw[k + 2] * a; A += a; }
  for (let k = 0; k < raw.length; k += 4) if (raw[k + 3] < 8) { raw[k] = R / A; raw[k + 1] = G / A; raw[k + 2] = B / A; }
  const ox = (i % 4) * C, oy = Math.floor(i / 4) * C; for (let y = 0; y < C; y++) raw.copy(img, ((oy + y) * 2048 + ox) * 4, y * C * 4, (y + 1) * C * 4);
}
const f = new URL('../../public/tex/terrain/leaf.webp', import.meta.url).pathname;
await sharp(img, { raw: { width: 2048, height: 2048, channels: 4 } }).webp({ quality: 88, alphaQuality: 90, exact: true }).toFile(f);
