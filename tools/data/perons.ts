// Peronfelületek a kész megállómodellekből: hová állhatnak az utasok. A ténylegesen megépített háromszögekből számol,
// így minden egyedi megállónál a látható peronon állnak. Futtatás: node tools/data/perons.ts → public/data/perons.json
import fs from 'node:fs';
import { WorldContext, type WorldData } from '../../src/world/context.ts';
import { MeshBuilder } from '../../src/core/mesh.ts';
import { SignAtlas } from '../../src/core/signs.ts';
import { stationLayers } from '../../src/stations/layer.ts';

const D = new URL('../../public/data/', import.meta.url), j = (f: string) => JSON.parse(fs.readFileSync(new URL(f, D), 'utf8')), dem = fs.readFileSync(new URL('dem.bin', D));
const w = new WorldContext({ track: j('track.json'), demMeta: j('dem.json'), osm: j('osm.json'), stations: j('stations.json'), dem: new Uint16Array(dem.buffer.slice(dem.byteOffset, dem.byteOffset + dem.byteLength)) } as WorldData);
type T = [number, number, number, number, number, number, number, number, number, number]; // ax ay ah bx by bh cx cy ch felfelé
const CELL = 2, grid = new Map<string, T[]>();
for (const c of w.chunks) {
  if (c.kind !== 'line' || !w.stations.some((s) => s.out.s > c.km0! - 250 && s.out.s < c.km1! + 250)) continue;
  const b = new MeshBuilder(); for (const l of stationLayers) l.build({ chunk: c, world: w, b, signs: new SignAtlas(2048) });
  for (const m of b.build().meshes) { const P = m.position, V = (i: number): [number, number, number] => [P[i * 3] + c.ox, c.oy - P[i * 3 + 2], P[i * 3 + 1] + c.oh];
    for (let i = 0; i < m.index.length; i += 3) { const a = V(m.index[i]), q = V(m.index[i + 1]), r = V(m.index[i + 2]), nz = (q[0] - a[0]) * (r[1] - a[1]) - (q[1] - a[1]) * (r[0] - a[0]), t: T = [...a, ...q, ...r, nz > 1e-6 ? 1 : 0]; const x0 = Math.floor(Math.min(a[0], q[0], r[0]) / CELL), x1 = Math.floor(Math.max(a[0], q[0], r[0]) / CELL), y0 = Math.floor(Math.min(a[1], q[1], r[1]) / CELL), y1 = Math.floor(Math.max(a[1], q[1], r[1]) / CELL); if ((x1 - x0) * (y1 - y0) > 40000) continue; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = `${x}|${y}`, l = grid.get(k); if (l) l.push(t); else grid.set(k, [t]); } } }
}
/** a legmagasabb járható felület a sínkorona körül; null, ha nincs, vagy tárgy áll ott */
function floor(x: number, y: number, rail: number): number | null {
  const l = grid.get(`${Math.floor(x / CELL)}|${Math.floor(y / CELL)}`); if (!l) return null; let top: number | null = null;
  for (const t of l) { if (!t[9]) continue; const d = (t[4] - t[7]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[1] - t[7]); if (Math.abs(d) < 1e-9) continue; const u = ((t[4] - t[7]) * (x - t[6]) + (t[6] - t[3]) * (y - t[7])) / d, v = ((t[7] - t[1]) * (x - t[6]) + (t[0] - t[6]) * (y - t[7])) / d; if (u < 0 || v < 0 || u + v > 1) continue; const h = u * t[2] + v * t[5] + (1 - u - v) * t[8]; if (h > rail + 0.12 && h < rail + 1.3 && (top === null || h > top)) top = h; }
  if (top === null) return null;
  for (const t of l) { const lo = Math.min(t[2], t[5], t[8]), hi = Math.max(t[2], t[5], t[8]); if (hi < top + 0.15 || lo > top + 1.75) continue; if (Math.min(t[0], t[3], t[6]) < x + 0.32 && Math.max(t[0], t[3], t[6]) > x - 0.32 && Math.min(t[1], t[4], t[7]) < y + 0.32 && Math.max(t[1], t[4], t[7]) > y - 0.32) return null; }
  return top;
}
const out: Record<string, unknown>[] = [];
for (const st of w.stations) for (const id of ['out', 'in'] as const) {
  const path = w.track.path(id), stop = Math.max(path.data.stops[st.index], (id === 'out' ? st.index === 0 : st.index === 19) ? 110 : 0), sides: { side: number; pts: number[][] }[] = [];
  for (const side of [-1, 1]) { const pts: number[][] = []; for (let s = stop - 104; s <= stop + 4; s += 1.5) { if (s < 0 || s > path.length) continue; const p = path.at(s), nx = Math.sin(p.heading) * side, ny = -Math.cos(p.heading) * side; for (let d = 2.1; d <= 5.4; d += 0.6) { const x = p.x + nx * d, y = p.y + ny * d, other = w.track.path(id === 'out' ? 'in' : 'out').project(x, y, 6); if (other && other.dist < 2) break; const h = floor(x, y, p.h); if (h !== null) pts.push([+x.toFixed(2), +y.toFixed(2), +h.toFixed(2), +s.toFixed(1), +(d * side).toFixed(1)]); } } sides.push({ side, pts }); }
  const best = sides.sort((a, b) => b.pts.length - a.pts.length)[0]; out.push({ station: st.index, track: id, side: best.side, pts: best.pts });
  console.log(st.index, st.name, id, best.side > 0 ? 'jobb' : 'bal', best.pts.length, `(másik: ${sides[1].pts.length})`);
}
fs.writeFileSync(new URL('perons.json', D), JSON.stringify(out)); console.log('kész', fs.statSync(new URL('perons.json', D)).size);
