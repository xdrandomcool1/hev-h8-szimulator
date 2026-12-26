// Terephálók: közeli darab (vágány mellett 1,25 m-es), távoli darab, és a teljes domborzat a láthatárig.
import type { LayerInput } from '../../context.ts';
import { smooth } from '../../../core/coords.ts';
import { listChunks } from '../../context.ts';
import { env, type Env } from './env.ts';
import { quadMesh } from './quad.ts';

/** terep-részletesség váltása (m). A ritka háló 180 m-rel előbb kezdődik és 30 cm-rel mélyebben fut, így a cellahatáron nincs rés. */
export const NEAR = 650;
const want = (dt: number): number => (dt < 9 ? 1.25 : dt < 24 ? 2.5 : dt < 80 ? 5 : dt < 170 ? 10 : 20);
/** a négyfa bontási szabálya: vágánytávolság, meredek rámpák, átjárók */
export function splitNear(e: Env): (cx: number, cy: number, s: number) => boolean {
  return (cx, cy, s) => { const d = Math.max(0, e.dTrack(cx, cy) - s * 0.71), w = want(d); if (s > w * 1.01 && (w > 2 || s > 2.6 || e.dTrack(cx, cy, 0, true) - s * 0.71 < 9)) return true; if (s > 2.6) for (const q of e.roads.seg.at(cx, cy)) { const o = Math.abs(q.h0 - e.world.ground.raw(q.x, q.y)); if (o > 0.5) { const t = Math.max(0, Math.min(1, ((cx - q.x) * q.dx + (cy - q.y) * q.dy) / q.l2)); if (Math.hypot(cx - q.x - q.dx * t, cy - q.y - q.dy * t) < q.hw + 2 + o * 1.6 + s * 0.71) return true; } } return false; };
}
const splitFar = (e: Env) => (cx: number, cy: number, s: number) => { const d = Math.max(0, e.dTrack(cx, cy) - s * 0.71); return s > (d < 14 ? 5 : d < 60 ? 10 : d < 170 ? 20 : 50) * 1.01; };

export function terrain({ chunk, world, b }: LayerInput, lod: 0 | 1): void {
  const e = env(world), g = world.ground, { ox, oy, oh } = chunk, x0 = chunk.x0!, y0 = chunk.y0!, size = chunk.size!, P: number[] = [];
  b.use('env_ground', lod ? [NEAR - 180, 1e9] : [0, NEAR], false);
  const vert = (x: number, y: number): number => {
    const h = e.surf(x, y), dt = e.dTrack(x, y), w = e.weights(x, y, dt), d = lod ? 6 : dt < 40 ? 0.8 : 3, own = Math.abs(h - g.heightAt(x, y)) > 0.2, f = own ? (X: number, Y: number) => e.surf(X, Y) : (X: number, Y: number) => g.heightAt(X, Y);
    const dx = f(x + d, y) - f(x - d, y), dy = f(x, y + d) - f(x, y - d), l = Math.hypot(dx, dy, 2 * d);
    b.color(Math.min(1, w[0]), Math.min(1, w[1]), Math.min(1, w[2])); const H = h - oh - (lod ? 0.3 : 0); const i = b.vert([x - ox, H, -(y - oy)], [-dx / l, (2 * d) / l, dy / l], w[3], w[4]); P[i * 3] = x - ox; P[i * 3 + 1] = H; P[i * 3 + 2] = -(y - oy); return i;
  };
  let skirt = lod ? 3 : 0.7; const sk = new Map<number, number>();
  const down = (i: number): number => { let k = sk.get(i); if (k === undefined) { b.color(0.4, 0, 0.1); sk.set(i, (k = b.vert([P[i * 3], P[i * 3 + 1] - skirt, P[i * 3 + 2]], [0, 1, 0], 0.1, 0))); } return k; };
  quadMesh(x0, y0, size, lod ? 50 : 20, lod ? 6.25 : 1.25, lod ? splitFar(e) : splitNear(e), { vert, tri: (a, c, d) => b.idx(a, c, d) }, undefined, (i, j) => { const k = down(i), l = down(j); b.idx(i, k, l); b.idx(i, l, j); });
  b.color(1);
}

/** Távoli táj: a teljes domborzati lefedettség (~22 × 17 km). A betöltött darabok alatt lejjebb húzódik. */
export function farTerrain({ chunk, world, b }: LayerInput): void {
  const { x0, y0, step, nx, ny } = world.ground.meta, e = env(world), g = world.ground, { ox, oy, oh } = chunk, tiles = new Set<number>(), key = (i: number, j: number) => (i + 512) * 4096 + j + 512;
  for (const c of listChunks(world.track)) if (c.kind === 'area') tiles.add(key(Math.round(c.x0! / 500), Math.round(c.y0! / 500)));
  const inside = (x: number, y: number) => tiles.has(key(Math.floor(x / 500), Math.floor(y / 500)));
  /** mélység a darabokkal fedett terület széle mögött (0 = szélen vagy kívül) */
  const depth = (x: number, y: number): number => { let m = 160; if (!inside(x + 1, y + 1) || !inside(x - 1, y - 1) || !inside(x + 1, y - 1) || !inside(x - 1, y + 1)) return 0; for (let r = 40; r <= 160; r += 40) for (let a = 0; a < 8; a++) if (!inside(x + Math.cos((a * Math.PI) / 4) * r, y + Math.sin((a * Math.PI) / 4) * r)) { m = r - 40; return m; } return m; };
  const X0 = Math.ceil(x0 / 800) * 800, Y0 = Math.ceil(y0 / 800) * 800, NX = Math.floor((x0 + (nx - 1) * step - X0) / 800), NY = Math.floor((y0 + (ny - 1) * step - Y0) / 800), size = Math.max(NX, NY) * 800;
  b.use('env_ground', [0, 1e9], false);
  const vert = (x: number, y: number): number => { const d = depth(x, y), h = g.raw(x, y) - (d > 0 ? 0.8 + d * 0.05 : 0.12), D = 25, dx = g.raw(x + D, y) - g.raw(x - D, y), dy = g.raw(x, y + D) - g.raw(x, y - D), l = Math.hypot(dx, dy, 2 * D), w = farCover(world, e, x, y); b.color(w[0], w[1], w[2]); return b.vert([x - ox, h - oh, -(y - oy)], [-dx / l, (2 * D) / l, dy / l], w[3], w[4]); };
  const dist = (x: number, y: number, s: number): number => { let m = 1e9; for (let i = 0; i < samp.length; i += 2) m = Math.min(m, (samp[i] - x) ** 2 + (samp[i + 1] - y) ** 2); return Math.sqrt(m) - s * 0.71; };
  const samp: number[] = []; for (let s = 0; s <= world.track.out.length; s += 250) { const p = world.track.out.at(s); samp.push(p.x, p.y); }
  quadMesh(X0, Y0, size, 800, 50, (cx, cy, s) => { const d = dist(cx, cy, s); return s > (d < 900 ? 50 : d < 2200 ? 100 : d < 4500 ? 200 : 400) * 1.01; }, { vert, tri: (a, c, d) => b.idx(a, c, d) }, (cx, cy, s) => cx + s / 2 > X0 + NX * 800 + 1 || cy + s / 2 > Y0 + NY * 800 + 1);
  b.color(1);
}
const patch = (x: number, y: number): number => { const v = Math.sin(x * 0.0021 + 1.3) * Math.cos(y * 0.0026 - 0.4) + 0.7 * Math.sin((x + y) * 0.0043 + 2) + 0.5 * Math.sin(x * 0.0091 - y * 0.0077); return v; };
/** A folyosón túli felszínborítás: nincs adat, ezért becslés (C). Erdő ott, ahol a felszínmodell magasabb a talajnál vagy meredek; egyébként mezőgazdasági táblák. */
export function farForest(world: LayerInput['world'], x: number, y: number): number {
  const { x0, y0, step, nx, ny } = world.ground.meta, i = Math.round((x - x0) / step), j = Math.round((y - y0) / step); if (i < 2 || j < 2 || i > nx - 3 || j > ny - 3) return 0; const D = world.data.dem, g = world.ground; let r = 0, m = -1e9, lo = 1e9;
  for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const h = D[(j + b) * nx + i + a] / 100; m = Math.max(m, h); lo = Math.min(lo, h); r += Math.max(0, h - g.raw(x0 + (i + a) * step, y0 + (j + b) * step)); }
  return smooth(1.0, 2.6, r / 25 + Math.max(0, (m - lo) / 100 - 0.08) * 14 + patch(x, y) * 0.35);
}
function farCover(world: LayerInput['world'], e: Env, x: number, y: number): [number, number, number, number, number] {
  if (e.dTrack(x, y) < 205) return e.weights(x, y, 100); const f = farForest(world, x, y), t = patch(x * 1.7 + 500, y * 1.9), farm = (1 - f) * smooth(0.1, 0.5, t) * 0.8, dry = (1 - f) * (1 - farm) * 0.45; return [dry, farm, f * 0.85, 0, 0];
}
