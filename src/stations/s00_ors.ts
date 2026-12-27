// Megálló 0: Örs vezér tere. Középperon az 1. és 2. vágány között, V-tető, 3. vágány a Kerepesi út felől.
// Méretek: OSM (A), fotó (B), kit/dims.ts és fotóarány (C). Ütközőbakot a pályaréteg építi.
import type { MeshBuilder, V2, V3 } from '../core/mesh.ts';
import type { TrackPath } from '../core/track.ts';
import { textSign } from '../core/signs.ts';
import type { WorldContext } from '../world/context.ts';
import {
  BIN_H, BIN_R, EDGE_CLEAR, HEV_BLUE, PLATFORM_H, RAIL_H, TACTILE_W, WHITE_W, YELLOW_INSET, YELLOW_W,
} from './kit/dims.ts';
import type { StationDef, StationInput } from './types.ts';

type XY = [number, number];
type TrackLike = { path: TrackPath };

const GREEN = 0x3f9a4e, GREEN_DK = 0x2f7a3c, STEEL = 0x9aa0a2, COL = 0x8b918c, ROOF = 0x8d948e, PAVE = 0xa9a7a1;
const TACT = 0xa8776a, WHITE = 0xe8e6de, YELL = 0xa8776a, SUGAR = 0x9aa3a8, SUGAR_DK = 0x6e767c, ORANGE = 0xd4782a;

function loc(ox: number, oy: number, oh: number, x: number, y: number, h: number): V3 {
  return [x - ox, h - oh, -(y - oy)];
}
function xz(ox: number, oy: number, x: number, y: number): V2 {
  return [x - ox, -(y - oy)];
}
function atLat(path: TrackPath, s: number, lat: number): XY {
  const p = path.at(s);
  return [p.x + Math.sin(p.heading) * lat, p.y - Math.cos(p.heading) * lat];
}
function chainOf(world: WorldContext, osm: number): TrackPath | null {
  return world.track.chains.find((c) => c.data.osm.includes(osm))?.path ?? null;
}
function areaOf(pts: XY[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}
function densify(pts: XY[], step = 2.2): XY[] {
  if (pts.length < 2) return pts;
  const o: XY[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / step));
    for (let k = 1; k <= n; k++) o.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  return o;
}
function ringOf(poly: number[]): XY[] {
  const p: XY[] = [];
  for (let k = 0; k < poly.length; k += 2) p.push([poly[k], poly[k + 1]]);
  if (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.4) p.pop();
  return p;
}
function clipClear(pts: XY[], tracks: TrackLike[]): XY[] {
  return pts.map(([x, y]) => {
    let q: XY = [x, y];
    for (const t of tracks) {
      const p = t.path.project(q[0], q[1], 6);
      if (!p || p.dist >= EDGE_CLEAR) continue;
      q = atLat(t.path, p.s, (p.d >= 0 ? 1 : -1) * EDGE_CLEAR);
    }
    return q;
  });
}
function nearestRail(tracks: TrackLike[], x: number, y: number): number {
  let h = 120.2;
  let best = 1e9;
  for (const t of tracks) {
    const p = t.path.project(x, y, 40);
    if (p && p.dist < best) {
      best = p.dist;
      h = t.path.at(p.s).h;
    }
  }
  return h;
}

function paving(b: MeshBuilder, ox: number, oy: number, oh: number, ring: XY[], railH: number): void {
  if (ring.length < 3) return;
  const local = ring.map(([x, y]) => xz(ox, oy, x, y));
  if (areaOf(ring) < 0) local.reverse();
  b.use('concrete', [0, 1e9], true).hex(PAVE).prism(local, railH - 0.22 - oh, railH + PLATFORM_H - oh);
}

function edgeStrip(b: MeshBuilder, ox: number, oy: number, oh: number, a: XY[], railH: number, inward: XY[]): void {
  const y = railH + PLATFORM_H + 0.004;
  b.use('concrete', [0, 220], false);
  for (let i = 0; i < a.length - 1; i++) {
    const p = a[i], q = a[i + 1], ix = inward[i][0], iy = inward[i][1];
    const w0: XY = [p[0] + ix * WHITE_W, p[1] + iy * WHITE_W], w1: XY = [q[0] + ix * WHITE_W, q[1] + iy * WHITE_W];
    b.hex(WHITE).quad(loc(ox, oy, oh, p[0], p[1], y), loc(ox, oy, oh, q[0], q[1], y), loc(ox, oy, oh, w1[0], w1[1], y), loc(ox, oy, oh, w0[0], w0[1], y));
    const t0: XY = [p[0] + ix * (WHITE_W + YELLOW_INSET), p[1] + iy * (WHITE_W + YELLOW_INSET)];
    const t1: XY = [q[0] + ix * (WHITE_W + YELLOW_INSET), q[1] + iy * (WHITE_W + YELLOW_INSET)];
    const t2: XY = [p[0] + ix * (WHITE_W + YELLOW_INSET + TACTILE_W), p[1] + iy * (WHITE_W + YELLOW_INSET + TACTILE_W)];
    const t3: XY = [q[0] + ix * (WHITE_W + YELLOW_INSET + TACTILE_W), q[1] + iy * (WHITE_W + YELLOW_INSET + TACTILE_W)];
    b.hex(TACT).quad(loc(ox, oy, oh, t0[0], t0[1], y + 0.006), loc(ox, oy, oh, t1[0], t1[1], y + 0.006), loc(ox, oy, oh, t3[0], t3[1], y + 0.006), loc(ox, oy, oh, t2[0], t2[1], y + 0.006));
    const y0: XY = [p[0] + ix * (WHITE_W + 0.04), p[1] + iy * (WHITE_W + 0.04)];
    const y1: XY = [q[0] + ix * (WHITE_W + 0.04), q[1] + iy * (WHITE_W + 0.04)];
    const y2: XY = [p[0] + ix * (WHITE_W + 0.04 + YELLOW_W), p[1] + iy * (WHITE_W + 0.04 + YELLOW_W)];
    const y3: XY = [q[0] + ix * (WHITE_W + 0.04 + YELLOW_W), q[1] + iy * (WHITE_W + 0.04 + YELLOW_W)];
    b.hex(YELL).quad(loc(ox, oy, oh, y0[0], y0[1], y + 0.003), loc(ox, oy, oh, y1[0], y1[1], y + 0.003), loc(ox, oy, oh, y3[0], y3[1], y + 0.003), loc(ox, oy, oh, y2[0], y2[1], y + 0.003));
  }
}

function railing(b: MeshBuilder, ox: number, oy: number, oh: number, pts: XY[], railH: number, skip?: (x: number, y: number) => boolean): void {
  const y0 = railH + PLATFORM_H, y1 = y0 + RAIL_H;
  b.use('metal', [0, 280], true).hex(GREEN);
  const kept: XY[] = [];
  for (const p of pts) {
    if (skip?.(p[0], p[1])) {
      if (kept.length > 1) railRun(b, ox, oy, oh, kept, y0, y1);
      kept.length = 0;
      continue;
    }
    kept.push(p);
  }
  if (kept.length > 1) railRun(b, ox, oy, oh, kept, y0, y1);
}
function railRun(b: MeshBuilder, ox: number, oy: number, oh: number, pts: XY[], y0: number, y1: number): void {
  b.use('metal', [0, 280], true).hex(GREEN);
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i % 2 === 0) b.cyl(loc(ox, oy, oh, x, y, y0), loc(ox, oy, oh, x, y, y1), 0.028, 0.028, 6);
  }
  const top = pts.map(([x, y]) => loc(ox, oy, oh, x, y, y1 - 0.04));
  const mid = pts.map(([x, y]) => loc(ox, oy, oh, x, y, y0 + RAIL_H * 0.52));
  if (top.length > 1) b.tube(top, 0.022, 6, false).tube(mid, 0.018, 6, false);
}

function inwardOf(edge: XY[], cx: number, cy: number): XY[] {
  return edge.map(([x, y], i) => {
    const q = edge[Math.min(edge.length - 1, i + 1)], p = edge[Math.max(0, i - 1)];
    let nx = -(q[1] - p[1]), ny = q[0] - p[0];
    const L = Math.hypot(nx, ny) || 1;
    nx /= L; ny /= L;
    if ((cx - x) * nx + (cy - y) * ny < 0) { nx = -nx; ny = -ny; }
    return [nx, ny];
  });
}

function vRoof(i: StationInput, t2: TrackPath, t1: TrackPath): void {
  const { b, chunk: { ox, oy, oh }, signs } = i;
  const s0 = 2, s1 = 112, step = 2;
  const cols: { x: number; y: number; h: number; nx: number; ny: number; hw: number }[] = [];
  b.use('metal', [0, 420], true);
  for (let s = s0; s <= s1 + 0.01; s += step) {
    const p2 = t2.at(s), pr = t1.project(p2.x, p2.y, 20);
    if (!pr) continue;
    const p1 = t1.at(pr.s);
    const dx = p1.x - p2.x, dy = p1.y - p2.y, L = Math.hypot(dx, dy) || 1;
    const nx = dx / L, ny = dy / L;
    const cx = (p2.x + p1.x) / 2, cy = (p2.y + p1.y) / 2;
    const hw = Math.max(2.4, L / 2 - EDGE_CLEAR - 0.18);
    cols.push({ x: cx, y: cy, h: p2.h, nx, ny, hw });
  }
  if (cols.length < 2) return;
  const plat = (h: number) => h + PLATFORM_H;
  const yC = 3.42, yE = 4.18, th = 0.11; // C: fotóarány, a kocsi 3,30 m-es teteje fölött
  for (let i = 0; i < cols.length - 1; i++) {
    const a = cols[i], c = cols[i + 1];
    const pt = (q: typeof a, side: number, up: number, extra = 0): V3 =>
      loc(ox, oy, oh, q.x + q.nx * side * q.hw, q.y + q.ny * side * q.hw, plat(q.h) + up + extra);
    const pc = (q: typeof a, up: number, extra = 0): V3 => loc(ox, oy, oh, q.x, q.y, plat(q.h) + up + extra);
    b.hex(ROOF);
    b.quad(pt(a, -1, yE), pt(c, -1, yE), pc(c, yC), pc(a, yC));
    b.quad(pc(a, yC), pc(c, yC), pt(c, 1, yE), pt(a, 1, yE));
    b.hex(0xa8aea8);
    b.quad(pc(a, yC, -th), pc(c, yC, -th), pt(c, -1, yE, -th), pt(a, -1, yE, -th));
    b.quad(pt(a, 1, yE, -th), pt(c, 1, yE, -th), pc(c, yC, -th), pc(a, yC, -th));
    b.hex(0x8f9690);
    for (let k = 1; k <= 5; k++) {
      const t = k / 6, sA = -1 + 2 * t;
      const ua = yE + (yC - yE) * Math.abs(sA), ub = ua;
      const pa = loc(ox, oy, oh, a.x + a.nx * sA * a.hw, a.y + a.ny * sA * a.hw, plat(a.h) + ua - th - 0.012);
      const pb = loc(ox, oy, oh, c.x + c.nx * sA * c.hw, c.y + c.ny * sA * c.hw, plat(c.h) + ub - th - 0.012);
      b.tube([pa, pb], 0.018, 4, false);
    }
    b.hex(STEEL);
    b.quad(pt(a, -1, yE, -th), pt(c, -1, yE, -th), pt(c, -1, yE), pt(a, -1, yE));
    b.quad(pt(a, 1, yE), pt(c, 1, yE), pt(c, 1, yE, -th), pt(a, 1, yE, -th));
  }
  // fénycsöves lámpatestek a V-tető alatt, a gerenda két oldalán váltakozva (C: osztás)
  for (let k = 2; k < cols.length - 1; k += 4) { const q = cols[k], c = cols[k + 1], sd = ((k - 2) / 4) % 2 ? 0.45 : -0.45, v = loc(ox, oy, oh, q.x + q.nx * sd * q.hw, q.y + q.ny * sd * q.hw, plat(q.h) + yC + (yE - yC) * 0.45 - th - 0.03); b.at(v[0], v[1], v[2], () => { b.inst('st_tube', undefined, [0, 400]); }, Math.atan2(c.x - q.x, -(c.y - q.y))); }
  b.use('metal', [0, 420], true);
  // középső gerenda + oszlopok
  b.use('metal', [0, 420], true).hex(COL);
  for (let i = 0; i < cols.length; i++) {
    const q = cols[i];
    if (i % 3 === 0) {
      b.box(...loc(ox, oy, oh, q.x, q.y, plat(q.h)), 0.26, yC - 0.04, 0.26);
      b.hex(0x4a524c).box(...loc(ox, oy, oh, q.x, q.y, plat(q.h) - 0.02), 0.40, 0.08, 0.40);
      b.hex(COL);
    }
  }
  const beam = cols.map((q) => loc(ox, oy, oh, q.x, q.y, plat(q.h) + yC - 0.08));
  b.hex(STEEL).tube(beam, 0.07, 6, false);

  // névtábla + AUTOCOM a tető nyugati végén, a peron belseje felé (B: 2023–2026 fotók)
  {
    const p2 = t2.at(6), pr = t1.project(p2.x, p2.y, 20);
    if (pr) {
      const p1 = t1.at(pr.s), cx = (p2.x + p1.x) / 2, cy = (p2.y + p1.y) / 2, ph = plat(p2.h);
      const rot = p2.heading - Math.PI / 2; // -Z kelet felé; a tábla +Z-je nyugat, a double miatt mindkét oldal
      b.at(cx - ox, ph - oh, -(cy - oy), () => {
        b.use('metal', [0, 300], true).hex(COL).box(0, 0, 0, 0.28, yC + 0.2, 0.28);
        signs.panel(b, 'ors-nev', 0, yE + 0.95, 0.08, 5.2, 1.08, textSign('Örs vezér tere', { bg: HEV_BLUE, fg: '#f4f7fb', weight: '700' }), { ppm: 150, double: true, range: [0, 300] });
        b.use('metal', [0, 260], true).hex(0x1c6a36).box(0, yC - 1.03, 0.1, 3.4, 1.7, 0.14);
        signs.panel(b, 'ors-autocom', 0, yC - 0.18, 0.18, 3.2, 1.5, (g, ww, hh) => {
          g.fillStyle = '#0c1210'; g.fillRect(0, 0, ww, hh);
          g.fillStyle = '#d8c27a'; g.font = `600 ${hh * 0.13}px Helvetica, Arial, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
          g.fillText('Örs vezér tere', ww * 0.06, hh * 0.16);
          g.fillStyle = '#e8c44a'; g.font = `600 ${hh * 0.12}px Helvetica, Arial, sans-serif`;
          ['12:33  GÖDÖLLŐ   1. VÁG.', '12:48  CSÖMÖR    1. VÁG.', '13:03  GÖDÖLLŐ   1. VÁG.'].forEach((t, k) => g.fillText(t, ww * 0.06, hh * (0.40 + k * 0.2)));
        }, { ppm: 170, double: true, range: [0, 240] });
        b.use('metal', [0, 180], true).hex(0x2a2e2c);
        for (let k = 0; k < 20; k++) b.box(-2.3 + k * 0.24, yE + 1.12, 0.08, 0.03, 0.18, 0.03);
      }, rot);
    }
  }
}

function trackSigns(i: StationInput, t2: TrackPath, t1: TrackPath, t3: TrackPath | null): void {
  const { b, signs, chunk: { ox, oy, oh } } = i;
  const put = (path: TrackPath, s: number, lat: number, n: string) => {
    b.with(path.frame(s, lat, PLATFORM_H, ox, oy, oh), () => {
      b.use('metal', [0, 180], true).hex(0x1a4f9c).box(0, 1.55, 0, 0.08, 0.42, 0.42);
      signs.panel(b, `ors-vg-${n}-${s}`, 0, 1.76, 0.05, 0.36, 0.36, textSign(n, { bg: '#1a4f9c', fg: '#fff', weight: '700' }), { ppm: 220, double: true, range: [0, 140] });
    });
  };
  put(t2, 18, -1.85, '2');
  put(t1, 22, 1.85, '1');
  if (t3) {
    const p2 = t2.at(18), pr = t3.project(p2.x, p2.y, 16);
    if (pr) put(t3, pr.s, 1.9, '3');
  }
}

function bins(i: StationInput, t2: TrackPath, t1: TrackPath): void {
  const { b, chunk: { ox, oy, oh } } = i;
  b.use('metal', [0, 160], true);
  for (const s of [14, 38, 62, 86]) {
    const p2 = t2.at(s), pr = t1.project(p2.x, p2.y, 20);
    if (!pr) continue;
    const p1 = t1.at(pr.s), x = (p2.x + p1.x) / 2, y = (p2.y + p1.y) / 2, h = p2.h + PLATFORM_H;
    b.hex(0xc5c8c4).cyl(loc(ox, oy, oh, x + 0.7, y, h), loc(ox, oy, oh, x + 0.7, y, h + BIN_H), BIN_R, BIN_R * 0.92, 10);
    b.hex(0x3d8a45).cyl(loc(ox, oy, oh, x - 0.85, y, h), loc(ox, oy, oh, x - 0.85, y, h + BIN_H), BIN_R, BIN_R * 0.92, 10);
  }
}

function footbridge(i: StationInput, railH: number): void {
  const { b, world, chunk: { ox, oy, oh } } = i;
  const deck = world.osm.way(85069872);
  if (!deck) return;
  const pts: XY[] = [];
  for (let k = 0; k < deck.p.length; k += 2) pts.push([deck.p[k], deck.p[k + 1]]);
  const H = 5.85; // C: gyalogoshíd űrszelvény a HÉV fölött, fotóarány
  const W = 3.4;
  b.use('concrete', [0, 500], true).hex(0x9a9b96);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const z0 = railH + H, z1 = z0 + 0.42;
    const a: XY = [x0 + nx * W / 2, y0 + ny * W / 2], c: XY = [x0 - nx * W / 2, y0 - ny * W / 2];
    const d: XY = [x1 - nx * W / 2, y1 - ny * W / 2], e: XY = [x1 + nx * W / 2, y1 + ny * W / 2];
    b.quad(loc(ox, oy, oh, a[0], a[1], z1), loc(ox, oy, oh, e[0], e[1], z1), loc(ox, oy, oh, d[0], d[1], z1), loc(ox, oy, oh, c[0], c[1], z1));
    b.quad(loc(ox, oy, oh, c[0], c[1], z0), loc(ox, oy, oh, d[0], d[1], z0), loc(ox, oy, oh, e[0], e[1], z0), loc(ox, oy, oh, a[0], a[1], z0));
    b.hex(0x8b8d88);
    b.quad(loc(ox, oy, oh, a[0], a[1], z0), loc(ox, oy, oh, e[0], e[1], z0), loc(ox, oy, oh, e[0], e[1], z1), loc(ox, oy, oh, a[0], a[1], z1));
    b.quad(loc(ox, oy, oh, d[0], d[1], z0), loc(ox, oy, oh, c[0], c[1], z0), loc(ox, oy, oh, c[0], c[1], z1), loc(ox, oy, oh, d[0], d[1], z1));
    b.hex(0x9a9b96);
    // korlát
    b.use('metal', [0, 360], true).hex(0xb0b4b0);
    b.tube([loc(ox, oy, oh, a[0], a[1], z1 + 1.05), loc(ox, oy, oh, e[0], e[1], z1 + 1.05)], 0.03, 6, false);
    b.tube([loc(ox, oy, oh, c[0], c[1], z1 + 1.05), loc(ox, oy, oh, d[0], d[1], z1 + 1.05)], 0.03, 6, false);
    b.use('concrete', [0, 500], true).hex(0x9a9b96);
  }
  // lépcsők: peron, Kerepesi, Sugár
  const stairs: [number, number, number, number][] = [
    [85.1, 5.8, 99.1, 8.1],
    [103.1, -20.5, 97.5, -27.9],
    [97.5, 20.1, 92.2, 22.6],
  ];
  for (const [x0, y0, x1, y1] of stairs) {
    const n = 16, top = railH + H + 0.42, bot = railH + PLATFORM_H;
    b.use('concrete', [0, 360], true).hex(0xa3a49e);
    for (let k = 0; k < n; k++) {
      const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, h = top + (bot - top) * t;
      b.box(...loc(ox, oy, oh, x, y, h - 0.18), 1.7, 0.18, 0.42);
    }
  }
  // hídpillérek
  b.use('concrete', [0, 500], true).hex(0x8e908a);
  for (const [x, y] of [[99.1, 8.1], [97.5, 20.1], [103.1, -20.5]] as XY[]) {
    const g = world.ground.heightAt(x, y);
    b.box(...loc(ox, oy, oh, x, y, g), 0.7, railH + H - g, 0.7);
  }
}

function sugar(i: StationInput): void {
  const { b, world, chunk: { ox, oy, oh } } = i;
  const w = world.osm.way(69307107);
  if (!w) return;
  const ring = ringOf(w.p);
  if (ring.length < 3) return;
  let cx = 0, cy = 0;
  for (const [x, y] of ring) { cx += x; cy += y; }
  cx /= ring.length; cy /= ring.length;
  const g = world.ground.heightAt(cx, cy);
  const H = 12.6; // C: OSM building:levels=3, fotón 3 szint + tetőgépészet
  const local = ring.map(([x, y]) => xz(ox, oy, x, y));
  if (areaOf(ring) < 0) local.reverse();
  b.use('wall', [0, 1e9], true).hex(SUGAR).prism(local, g - oh, g + H - oh, { top: false });
  b.use('roof', [0, 1e9], true).hex(SUGAR_DK).flat(local, g + H - oh);
  b.use('wall', [0, 800], false).hex(0x6f8ea3);
  for (let f = 0; f < 3; f++) for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 6) continue;
    const y0 = g + 1.1 + f * 3.7, y1 = y0 + 1.7;
    b.quad(loc(ox, oy, oh, p[0], p[1], y0), loc(ox, oy, oh, q[0], q[1], y0), loc(ox, oy, oh, q[0], q[1], y1), loc(ox, oy, oh, p[0], p[1], y1));
  }
  // narancs sáv a HÉV felőli oldalon (B: fotó)
  b.use('wall', [0, 700], true).hex(ORANGE);
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if (my > 55) continue; // csak a peron felőli homlokzat
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 4) continue;
    b.quad(loc(ox, oy, oh, p[0], p[1], g + 4.1), loc(ox, oy, oh, q[0], q[1], g + 4.1), loc(ox, oy, oh, q[0], q[1], g + 5.0), loc(ox, oy, oh, p[0], p[1], g + 5.0));
  }
  const p2 = i.world.track.out.at(70);
  b.with(i.world.track.out.frame(70, -18, 0, ox, oy, oh), () => {
    i.signs.panel(b, 'sugar-logo', 0, g - p2.h + 9.4, 0.2, 8.5, 1.6, textSign('SUGÁR', { bg: '#8b9398', fg: '#e25a1c', weight: '800' }), { ppm: 80, range: [0, 500] });
  });
}

function police(i: StationInput): void {
  const { b, world, chunk: { ox, oy, oh } } = i;
  const w = world.osm.way(1525577084);
  if (!w) return;
  const ring = ringOf(w.p);
  let cx = 0, cy = 0;
  for (const [x, y] of ring) { cx += x; cy += y; }
  cx /= ring.length; cy /= ring.length;
  const g = world.ground.heightAt(cx, cy);
  const local = ring.map(([x, y]) => xz(ox, oy, x, y));
  if (areaOf(ring) < 0) local.reverse();
  b.use('metal', [0, 280], true).hex(0x2a5aa8).prism(local, g - oh, g + 2.55 - oh, { top: false });
  b.hex(0xe8eaee).flat(local, g + 2.55 - oh);
}

function fence3(i: StationInput, outer: XY[], railH: number): void {
  const { b, chunk: { ox, oy, oh } } = i;
  b.use('metal', [0, 260], true).hex(GREEN_DK);
  for (let i = 0; i < outer.length; i++) {
    const [x, y] = outer[i];
    b.cyl(loc(ox, oy, oh, x, y, railH), loc(ox, oy, oh, x, y, railH + 1.35), 0.03, 0.03, 5);
    if (i) {
      const [x0, y0] = outer[i - 1];
      b.quad(loc(ox, oy, oh, x0, y0, railH + 0.15), loc(ox, oy, oh, x, y, railH + 0.15), loc(ox, oy, oh, x, y, railH + 1.28), loc(ox, oy, oh, x0, y0, railH + 1.28));
    }
  }
}

function islandFromTracks(t2: TrackPath, t1: TrackPath): { ring: XY[]; south: XY[]; north: XY[]; cx: number; cy: number } {
  const south: XY[] = [], north: XY[] = [];
  for (let s = -6; s <= 176; s += 2) {
    const p2 = t2.at(Math.max(0, Math.min(t2.length, s)));
    const pr = t1.project(p2.x, p2.y, 24);
    if (!pr) continue;
    const p1 = t1.at(pr.s);
    const dx = p1.x - p2.x, dy = p1.y - p2.y, L = Math.hypot(dx, dy) || 1;
    south.push([p2.x + (dx / L) * EDGE_CLEAR, p2.y + (dy / L) * EDGE_CLEAR]);
    north.push([p1.x - (dx / L) * EDGE_CLEAR, p1.y - (dy / L) * EDGE_CLEAR]);
  }
  const ring = [...south, ...north.slice().reverse()];
  let cx = 0, cy = 0;
  for (const [x, y] of ring) { cx += x; cy += y; }
  return { ring, south, north, cx: cx / ring.length, cy: cy / ring.length };
}

function sidePlatform(t3: TrackPath, t2: TrackPath): { ring: XY[]; inner: XY[]; outer: XY[]; cx: number; cy: number } {
  const inner: XY[] = [], outer: XY[] = [];
  for (let s = 0; s <= 125; s += 2) {
    const p2 = t2.at(s);
    const pr = t3.project(p2.x, p2.y, 16);
    if (!pr) continue;
    const p = t3.at(pr.s);
    const dx = p.x - p2.x, dy = p.y - p2.y, L = Math.hypot(dx, dy) || 1;
    inner.push([p.x + (dx / L) * EDGE_CLEAR, p.y + (dy / L) * EDGE_CLEAR]);
    outer.push([p.x + (dx / L) * (EDGE_CLEAR + 3.15), p.y + (dy / L) * (EDGE_CLEAR + 3.15)]);
  }
  const ring = [...inner, ...outer.slice().reverse()];
  let cx = 0, cy = 0;
  for (const [x, y] of ring) { cx += x; cy += y; }
  return { ring, inner, outer, cx: cx / Math.max(1, ring.length), cy: cy / Math.max(1, ring.length) };
}

/** Burkolt előtér a peron feje előtt a villamos- és buszvégállomás felé. B: 8., 30. fotó; határa C. */
function forecourt(i: StationInput): void {
  const { b, chunk, world } = i, path = world.track.out, P = (s: number, d: number): V3 => { const [x, y] = atLat(path, s, d); return [x - chunk.ox, world.ground.heightAt(x, y) + 0.05 - chunk.oh, -(y - chunk.oy)]; };
  b.use('st_asphalt', [0, 700], false).color(0.92); for (let s = -46; s < -2; s += 4) for (let d = -30; d < 4; d += 4) b.quadUp(P(s, d), P(s + 4, d), P(s + 4, d + 4), P(s, d + 4)); b.color(1);
}

function build(i: StationInput): void {
  forecourt(i);
  const { world, b, chunk } = i;
  const t2 = world.track.out;
  const t1 = chainOf(world, 99016789);
  const t3 = chainOf(world, 1107072987);
  if (!t1) return;
  const railH = t2.at(20).h;
  const { ox, oy, oh } = chunk;

  const isl = islandFromTracks(t2, t1);
  paving(b, ox, oy, oh, isl.ring, railH);
  edgeStrip(b, ox, oy, oh, isl.south, railH, inwardOf(isl.south, isl.cx, isl.cy));
  edgeStrip(b, ox, oy, oh, isl.north, railH, inwardOf(isl.north, isl.cx, isl.cy));

  if (t3) {
    const side = sidePlatform(t3, t2);
    paving(b, ox, oy, oh, side.ring, railH);
    edgeStrip(b, ox, oy, oh, side.inner, railH, inwardOf(side.inner, side.cx, side.cy));
    fence3(i, side.outer, railH);
  }

  vRoof(i, t2, t1);
  trackSigns(i, t2, t1, t3);
  bins(i, t2, t1);
  footbridge(i, railH);
  sugar(i);
  police(i);

  b.color(1);
}

export const station: StationDef = { index: 0, build };
