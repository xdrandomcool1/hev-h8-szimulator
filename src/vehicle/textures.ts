// Az MXA kódból rajzolt textúrái: üléshuzat, gumipadló. Determinisztikus, a 2023-09-29_H8_HÉV_utastér.jpg színeivel (B).
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { rng } from '../core/rng.ts';

type G = CanvasRenderingContext2D;
function canvas(w: number, h: number, draw: (g: G) => void, rep: [number, number]): CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(1 / rep[0], 1 / rep[1]); t.anisotropy = 8; return t;
}
let up: CanvasTexture | null = null, fl: CanvasTexture | null = null;
/** barna–narancs–fekete szilánkmintás plüss, 0,38 m-es ismétléssel */
export function upholstery(): CanvasTexture {
  return (up ??= canvas(512, 512, (g) => {
    const S = 512, r = rng(8), wrap = (f: (x: number, y: number) => void, x: number, y: number) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -140 && x + dx < S + 140 && y + dy > -140 && y + dy < S + 140) f(x + dx, y + dy); };
    g.fillStyle = '#a5836a'; g.fillRect(0, 0, S, S);
    const pal = ['#c49b78', '#b4865f', '#d3ad86', '#8c6853', '#ab8c76', '#c48d5a', '#7a5747', '#dcbc98', '#a07a66'];
    const shard = (x: number, y: number, l: number, w: number, a: number, col: string, streak: number) => {
      const pts: [number, number][] = [[-l / 2, -w * 0.2], [-l * 0.2, -w / 2], [l * 0.35, -w * 0.42], [l / 2, w * 0.1], [l * 0.1, w / 2], [-l * 0.36, w * 0.36]].map(([p, q]) => [p + (r() - 0.5) * l * 0.18, q + (r() - 0.5) * w * 0.3]);
      const lines = Array.from({ length: streak }, () => [r() - 0.5, r() - 0.5, 0.3 + r() * 0.5, r()]);
      wrap((X, Y) => { g.save(); g.translate(X, Y); g.rotate(a); g.beginPath(); pts.forEach(([p, q], i) => (i ? g.lineTo(p, q) : g.moveTo(p, q))); g.closePath(); g.fillStyle = col; g.fill(); g.clip(); for (const [u, v, k, c] of lines) { g.strokeStyle = c > 0.5 ? 'rgba(20,12,12,.55)' : 'rgba(235,190,140,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo((u - k / 2) * l, v * w); g.lineTo((u + k / 2) * l, v * w + 2); g.stroke(); } g.restore(); }, x, y);
    };
    for (let i = 0; i < 120; i++) shard(r() * S, r() * S, 70 + r() * 80, 26 + r() * 40, [-0.7, 0.75, -0.2, 1.3][Math.floor(r() * 4)] + (r() - 0.5) * 0.35, pal[Math.floor(r() * pal.length)], 5);
    for (let i = 0; i < 58; i++) shard(r() * S, r() * S, 40 + r() * 85, 10 + r() * 24, [-0.75, 0.8, 0.1][Math.floor(r() * 3)] + (r() - 0.5) * 0.4, ['#231718', '#2e1d1c', '#1b1214', '#43281f'][Math.floor(r() * 4)], 4);
    for (let i = 0; i < 26; i++) shard(r() * S, r() * S, 24 + r() * 40, 8 + r() * 14, r() * 3, ['#cf8a45', '#e0b486', '#b8693a'][Math.floor(r() * 3)], 2);
    const d = g.getImageData(0, 0, S, S); for (let i = 0; i < d.data.length; i += 4) { const x = (i / 4) % S, y = Math.floor(i / 4 / S), k = 0.86 + 0.14 * Math.sin(x * 1.57) * Math.sin(y * 1.57) + (r() - 0.5) * 0.16; d.data[i] *= k; d.data[i + 1] *= k; d.data[i + 2] *= k; } g.putImageData(d, 0, 0);
  }, [0.38, 0.38]));
}
/** sötétszürke bordás gumipadló, 0,12 m-es ismétléssel */
export function rubberFloor(): CanvasTexture {
  return (fl ??= canvas(256, 256, (g) => {
    const S = 256, r = rng(3); g.fillStyle = '#4b4b4a'; g.fillRect(0, 0, S, S); const n = 8, q = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + (j % 2) * 0.5 + 0.5) * q, y = (j + 0.5) * q; for (const dx of [0, -S]) { g.fillStyle = '#343434'; g.beginPath(); g.ellipse(x + dx, y + 1.5, q * 0.42, q * 0.34, 0, 0, 7); g.fill(); g.fillStyle = '#5b5a58'; g.beginPath(); g.ellipse(x + dx, y - 1, q * 0.36, q * 0.27, 0, 0, 7); g.fill(); } }
    const d = g.getImageData(0, 0, S, S); for (let i = 0; i < d.data.length; i += 4) { const k = 0.9 + r() * 0.2; d.data[i] *= k; d.data[i + 1] *= k; d.data[i + 2] *= k; } g.putImageData(d, 0, 0);
  }, [0.16, 0.16]));
}
