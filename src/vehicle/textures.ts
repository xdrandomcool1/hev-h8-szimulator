// Az MXA kódból rajzolt textúrái: üléshuzat, gumipadló. Determinisztikus, a 2023-09-29_H8_HÉV_utastér.jpg színeivel (B).
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { rng } from '../core/rng.ts';

type G = CanvasRenderingContext2D;
function canvas(w: number, h: number, draw: (g: G) => void, rep: [number, number]): CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(1 / rep[0], 1 / rep[1]); t.anisotropy = 8; return t;
}
let up: CanvasTexture | null = null, fl: CanvasTexture | null = null;
/** barna–okker–fekete ecsetvonásos, szilánkos plüss (B, 2023-09-29_H8_HÉV_utastér.jpg), 0,46 m-es ismétléssel */
export function upholstery(): CanvasTexture {
  return (up ??= canvas(1024, 1024, (g) => {
    const S = 1024, r = rng(8), wrap = (f: () => void, x: number, y: number, R: number) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -R && x + dx < S + R && y + dy > -R && y + dy < S + R) { g.save(); g.translate(x + dx, y + dy); f(); g.restore(); } };
    g.fillStyle = '#8d705a'; g.fillRect(0, 0, S, S);
    /** rojtos szélű, hosszúkás folt a szálirányban húzott csíkokból */
    const stroke = (x: number, y: number, l: number, w: number, a: number, cols: string[], ragged: number) => {
      const n = Math.max(3, Math.round(w / 5)), T = Array.from({ length: n }, (_, i) => { const e = 1 - Math.abs((i + 0.5) / n - 0.5) * 1.1; return [i, -l / 2 * e - r() * ragged, l / 2 * e + r() * ragged, r()]; }); const col = cols[Math.floor(r() * cols.length)], alt = cols[Math.floor(r() * cols.length)];
      wrap(() => { g.rotate(a); for (const [i, p, q, c] of T) { g.fillStyle = c < 0.8 ? col : alt; g.fillRect(p, -w / 2 + (i * w) / n, q - p, w / n + 1.2); } }, x, y, l);
    };
    const dir = () => [-0.72, 0.68, -0.35, 1.25][Math.floor(r() * 4)] + (r() - 0.5) * 0.4;
    for (let i = 0; i < 170; i++) stroke(r() * S, r() * S, 90 + r() * 120, 50 + r() * 70, dir(), ['#b48c62', '#9a7a62', '#c29c74', '#7d6150', '#a68872', '#87674f'], 26);
    for (let i = 0; i < 70; i++) stroke(r() * S, r() * S, 80 + r() * 110, 22 + r() * 40, dir(), ['#cfa878', '#d8b48a', '#c08a4c', '#b98e6a'], 22);
    for (let i = 0; i < 58; i++) stroke(r() * S, r() * S, 60 + r() * 100, 22 + r() * 44, dir(), ['#33262a', '#43322d', '#2c2122', '#574035', '#4a3a34'], 40);
    for (let i = 0; i < 60; i++) stroke(r() * S, r() * S, 40 + r() * 70, 8 + r() * 14, dir(), ['#cf9650', '#5d463b', '#dcbb93', '#6b5244'], 16);
    // szövött plüss: apró, soronként eltolt szálak
    const d = g.getImageData(0, 0, S, S); for (let i = 0; i < d.data.length; i += 4) { const x = (i / 4) % S, y = Math.floor(i / 4 / S), k = 0.90 + 0.13 * Math.sin((x + (Math.floor(y / 3) % 2) * 2.5) * 1.2566) * Math.sin(y * 1.0472) + (r() - 0.5) * 0.2; d.data[i] *= k; d.data[i + 1] *= k; d.data[i + 2] *= k; } g.putImageData(d, 0, 0);
  }, [0.46, 0.46]));
}
/** sötétszürke bordás gumipadló, 0,12 m-es ismétléssel */
export function rubberFloor(): CanvasTexture {
  return (fl ??= canvas(256, 256, (g) => {
    const S = 256, r = rng(3); g.fillStyle = '#3f403f'; g.fillRect(0, 0, S, S); const n = 8, q = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + (j % 2) * 0.5 + 0.5) * q, y = (j + 0.5) * q; for (const dx of [0, -S]) { g.fillStyle = '#2b2b2c'; g.beginPath(); g.ellipse(x + dx, y + 1.5, q * 0.42, q * 0.34, 0, 0, 7); g.fill(); g.fillStyle = '#525250'; g.beginPath(); g.ellipse(x + dx, y - 1, q * 0.36, q * 0.27, 0, 0, 7); g.fill(); } }
    const d = g.getImageData(0, 0, S, S); for (let i = 0; i < d.data.length; i += 4) { const k = 0.9 + r() * 0.2; d.data[i] *= k; d.data[i + 1] *= k; d.data[i + 2] *= k; } g.putImageData(d, 0, 0);
  }, [0.16, 0.16]));
}
