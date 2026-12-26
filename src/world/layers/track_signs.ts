// Fényjelzők, sebességjelző táblák, hektométertáblák, ütközőbakok. Hely: OSM, ahol van (A); a hiányzó sebességtáblák a sebességváltásoknál (C).
import type { LayerInput } from '../context.ts';
import type { MeshBuilder } from '../../core/mesh.ts';
import type { DrawFn } from '../../core/signs.ts';
import type { OsmNode } from '../../core/types.ts';
import type { TrackPoint } from '../../core/track.ts';
import { type Plan, G2, type Line } from './track_plan.ts';
import { frameAt } from './track.ts';

/** A tools/data/signals.ts kapcsolja be: feljegyzi a fényjelzők végleges helyét. */
export interface SignalSpot { ref: string; line: string; s: number; dir: 1 | -1; x: number; y: number; h: number; heading: number; red: boolean }
export const signalLog: { on: boolean; list: SignalSpot[] } = { on: false, list: [] };
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif', YEL = '#f2b81c';
const txt = (s: string, bg: string, fg: string, border = ''): DrawFn => (g, w, h) => { g.fillStyle = bg; g.fillRect(-1, -1, w + 2, h + 2); if (border) { g.strokeStyle = border; g.lineWidth = Math.max(2, h * 0.05); g.strokeRect(g.lineWidth, g.lineWidth, w - 2 * g.lineWidth, h - 2 * g.lineWidth); } g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let f = h * 0.8; g.font = `700 ${f}px ${FONT}`; const m = g.measureText(s).width; if (m > w * 0.86) f *= (w * 0.86) / m; g.font = `700 ${f}px ${FONT}`; g.fillText(s, w / 2, h * 0.54); };
const vee = (up: boolean): DrawFn => (g, w, h) => { g.fillStyle = YEL; g.fillRect(-1, -1, w + 2, h + 2); g.strokeStyle = '#141414'; g.lineWidth = w * 0.16; g.lineJoin = 'miter'; g.beginPath(); const a = h * 0.16, z = h * 0.84; if (up) { g.moveTo(w * 0.24, z); g.lineTo(w * 0.5, a + h * 0.1); g.lineTo(w * 0.76, z); } else { g.moveTo(w * 0.24, a); g.lineTo(w * 0.5, z - h * 0.1); g.lineTo(w * 0.76, a); } g.stroke(); };

export function buildSigns(i: LayerInput, P: Plan): void {
  const { ox, oy, oh, km0, km1 } = i.chunk, net = i.world.track, b = i.b, own = (km: number) => { const k = Math.min(net.out.length - 1, Math.max(0, km)); return k >= km0! && k < km1!; };
  /** keret a vágány mellett; facing: a menetirány, amelynek a tábla szól (1 = a vágány s-e szerint). A keret +Z felé (a vonat felé) néz. */
  const beside = (L: Line, s: number, dir: 1 | -1, left: number, fn: (gy: number) => void) => { const p0 = L.path.at(s), p: TrackPoint = { ...p0, heading: p0.heading + (dir > 0 ? 0 : Math.PI), cant: 0, grade: 0 }, x = p.x + Math.sin(p.heading) * left, y = p.y - Math.cos(p.heading) * left; b.with(frameAt(p, left, 0, ox, oy, oh), () => fn(Math.max(-1.4, i.world.ground.heightAt(x, y) - p.h))); };
  /** szabad oldalhely a kívánt oldalon: a szomszéd vágánytól is legalább 1,75 m */
  const room = (L: Line, s: number, dir: 1 | -1, side: number): number => { const p = L.path.at(s), h = p.heading + (dir > 0 ? 0 : Math.PI); let best = side * 2.1, bv = -1; for (const c of [2.1, 2.0, 2.225, 2.5, 1.9]) for (const q of [side, -side]) { const x = p.x + Math.sin(h) * c * q, y = p.y - Math.cos(h) * c * q, m = Math.min(1.9, ...P.near(x, y, 4).map((e) => e.dist)) - (q === side ? 0 : 0.35); if (m > bv + 0.02) { bv = m; best = c * q; } } return best; };
  const post = (gy: number, h: number, r = 0.03, col = 0x8b9296) => b.use('trk_steel', [0, 260], true).hex(col).cyl([0, gy - 0.2, 0], [0, h, 0], r, r, 6);
  const plate = (key: string, y: number, w: number, h: number, f: DrawFn, range: [number, number] = [0, 200]) => { b.use('trk_steel', [0, 260], true).hex(0x6d7274).box(0, y - h / 2, 0.028, w, h, 0.012); i.signs.panel(b, key, 0, y, 0.036, w, h, f, { ppm: 160, range }); };
  /** lefelé mutató sárga háromszög számmal: előjelző (B: Cinkota, Kerepes fotó) */
  const tri = (n: string, y: number) => { b.use('trk_steel', [0, 260], true).hex(0x6d7274); const z = 0.03; b.hex(0xe0a512).tri([-0.3, y + 0.24, z], [0, y - 0.28, z], [0.3, y + 0.24, z]).hex(0x6d7274).tri([0.3, y + 0.24, z - 0.01], [0, y - 0.28, z - 0.01], [-0.3, y + 0.24, z - 0.01]); i.signs.panel(b, `tri${n}`, 0, y + 0.08, z + 0.006, 0.2, 0.26, txt(n, YEL, '#141414'), { ppm: 200, range: [0, 160] }); };

  // --- OSM-jelzők
  const ways = i.world.osm.file.ways, dirOf = (q: OsmNode, L: Line, s: number): 1 | -1 => { const w = ways.find((e) => e.n?.includes(q.i) && e.t.railway === 'light_rail'); if (!w) return 1; const k = w.n!.indexOf(q.i), a = Math.max(0, k - 1), z = Math.min(w.n!.length - 1, k + 1), h = Math.atan2(w.p[z * 2 + 1] - w.p[a * 2 + 1], w.p[z * 2] - w.p[a * 2]), al = Math.cos(h - L.path.at(s).heading) > 0 ? 1 : -1; return (q.t['railway:signal:direction'] === 'backward' ? -al : al) as 1 | -1; };
  const boards: { line: number; s: number }[] = [];
  for (const q of i.world.osm.file.nodes) {
    if (q.t.railway !== 'signal') continue; const e = P.near(q.x, q.y, 3).filter((l) => l.line.kind !== 'mav').sort((x, y) => x.dist - y.dist)[0]; if (!e) continue; const km = net.out.project(q.x, q.y, 60)?.s ?? 0; if (q.t['railway:signal:speed_limit:form'] || q.t['railway:signal:speed_limit_distant:form']) boards.push({ line: e.line.i, s: e.s }); if (!own(km)) continue;
    const dir = dirOf(q, e.line, e.s), side = q.t['railway:signal:position'] === 'right' ? 1 : -1, lat = room(e.line, e.s, dir, side), ins = q.t.inscription;
    if (q.t['railway:signal:main:form'] === 'light' && signalLog.on) { const p = e.line.path.at(e.s), h = p.heading + (dir > 0 ? 0 : Math.PI); signalLog.list.push({ ref: q.t.ref ?? '', line: String(e.line.key), s: e.s, dir, x: p.x + Math.sin(h) * lat, y: p.y - Math.cos(h) * lat, h: p.h, heading: h, red: !/^(K|V|B|C|A|E)/.test(q.t.ref ?? '') }); }
    if (q.t['railway:signal:main:form'] === 'light') beside(e.line, e.s, dir, lat, (gy) => signal(b, i, gy, q.t.ref ?? '', !/^(K|V|B|C|A|E)/.test(q.t.ref ?? '')));
    else if (q.t['railway:signal:crossing:form'] === 'light') beside(e.line, e.s, dir, lat, (gy) => { post(gy, 2.6, 0.04); b.use('trk_steel', [0, 260], true).hex(0x121516).cyl([0, 2.75, 0.02], [0, 2.75, 0.1], 0.24, 0.24, 18).hex(0xf5f2e6).cyl([0, 2.75, 0.1], [0, 2.75, 0.11], 0.09, 0.09, 12); plate(`u${q.t.ref}`, 2.3, 0.34, 0.2, txt(q.t.ref ?? '', '#f4f2ea', '#111', '#111')); });
    else if (ins && q.t['railway:signal:speed_limit_distant:form']) beside(e.line, e.s, dir, lat, (gy) => { post(gy, 1.95); tri(ins, 1.7); });
    else if (ins) beside(e.line, e.s, dir, lat, (gy) => { post(gy, 1.95); plate(`v${ins}`, 1.7, 0.36, 0.5, vee(ins === 'Λ')); });
  }
  // --- a hiányzó sebességtáblák
  for (const L of P.lines.slice(0, 2)) { const sp = L.path.data.speed; for (let k = 1; k < sp.length; k++) { const s = sp[k][0], v = sp[k][2], down = v < sp[k - 1][2]; for (const [at, kind] of [[s, 0], [s - 200, 1]] as [number, number][]) { if (at < 30 || at > L.path.length - 5 || (!down && kind)) continue; const km = net.toKm(L.key as 'out' | 'in', at); if (!own(km) || (km < 520) || i.world.osm.file.nodes.some((q) => q.t.railway === 'signal' && q.t.inscription && Math.hypot(q.x - L.path.at(at).x, q.y - L.path.at(at).y) < 60)) continue; const lat = room(L, at, 1, -1); beside(L, at, 1, lat, (gy) => { post(gy, 1.95); if (kind) tri(String(v / 10), 1.7); else plate(down ? 'vV' : 'vΛ', 1.7, 0.36, 0.5, vee(!down)); }); } } }
  // --- hektométertáblák: terepi szelvény = km + 7,95 km (A), a feltérképezett pontok a saját helyükön
  const ms = i.world.osm.file.nodes.filter((q) => q.t.railway === 'milestone' && q.t['railway:position']).map((q) => ({ q, e: net.out.project(q.x, q.y, 12) })).filter((r) => r.e);
  for (let n = 80; n <= 326; n++) { const label = (n / 10).toFixed(1).replace('.', ','), found = ms.filter((r) => Math.round(+r.q.t['railway:position'] * 10) === n), km = found.length ? found.reduce((a, r) => a + r.e!.s, 0) / found.length : n * 100 - 7950; if (km < 2 || km > net.out.length - 1 || !own(km)) continue;
    for (const L of P.lines.slice(0, 2)) { const s = net.fromKm(L.key as 'out' | 'in', km); if (s < L.s0 || s > L.s1) continue; const lat = room(L, s, 1, -1); beside(L, s, 1, lat, (gy) => { b.use('trk_conc', [0, 160], false).color(1).box(0, gy - 0.2, 0, 0.16, 0.35 - gy, 0.12); for (const r of [0, Math.PI]) b.at(0, 0, 0, () => i.signs.panel(b, `hm${label}`, 0, 0.24, 0.065, 0.3, 0.2, txt(label, '#f3f1ea', '#111'), { ppm: 200, range: [0, 90] }), r); }); } }
  // --- ütközőbakok
  const bufs = i.world.osm.file.nodes.filter((q) => q.t.railway === 'buffer_stop').map((q) => ({ q, e: P.near(q.x, q.y, 2.5).filter((l) => l.line.kind !== 'mav').sort((x, y) => x.dist - y.dist)[0] })).filter((r) => r.e);
  for (const { q, e } of bufs) { const km = net.out.project(q.x, q.y, 400)?.s ?? 0; if (!own(km)) continue; const L = e.line, atStart = e.s < L.path.length / 2, s = atStart ? Math.max(e.s, 1.4) : Math.min(e.s, L.path.length - 1.4), ors = km < 100, god = km > 24600, p0 = L.path.at(s), p = { ...p0, heading: p0.heading + (atStart ? 0 : Math.PI) }; const num = ors ? (L.key === 'out' ? '2.' : Math.abs(net.out.project(p.x, p.y, 40)?.d ?? 0) > 8 ? '1.' : '3.') : ''; b.with(frameAt(p, 0, 0, ox, oy, oh), () => (ors || god ? buffer(b, i, num, god) : simple(b))); }
  b.color(1);
}
/** Fényjelző: fekete-fehér árboc, ovális fekete lámpaházon fehér szegély, névtábla (B: Cinkota K3, Kerepes). A világító lencsét a render/dyn/signals.ts teszi rá. */
function signal(b: MeshBuilder, i: LayerInput, gy: number, ref: string, _red: boolean): void {
  b.use('trk_steel', [0, 500], true); b.hex(0x24282a).box(0, gy - 0.2, 0, 0.36, 0.5, 0.36); const y0 = gy + 0.3, n = 6, st = (2.75 - y0) / n; for (let k = 0; k < n; k++) b.hex(k % 2 ? 0xe9e7df : 0x17191a).cyl([0, y0 + st * k, 0], [0, y0 + st * (k + 1), 0], 0.075, 0.075, 10, false);
  const oval = (z0: number, z1: number, rx: number, ry: number, col: number) => { b.hex(col); const r: [number, number][] = Array.from({ length: 16 }, (_, k) => { const t = (k / 16) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.abs(c) ** 0.7 * rx, 3.55 + Math.sign(s) * Math.abs(s) ** 0.7 * ry]; }); b.sweep(r, [[0, 0, z1], [0, 0, z0]], { closed: true }); };
  oval(0.0, 0.05, 0.31, 0.62, 0xe9e7df); oval(0.02, 0.07, 0.275, 0.585, 0x0f1112); b.hex(0x0f1112).box(0, 3.0, -0.16, 0.36, 1.1, 0.26);
  for (const [y, c, on] of [[3.86, 0x1fbf5a, false], [3.55, 0xd22a1e, false], [3.24, 0xd9a21c, false]] as [number, number, boolean][]) { b.hex(0x0b0c0d).cyl([0, y, 0.07], [0, y, 0.2], 0.115, 0.115, 12, false); if (on) b.use('trk_lamp', [0, 1200], false); b.hex(on ? c : 0x1b1d1c).cyl([0, y, 0.075], [0, y, 0.09], 0.1, 0.1, 12); b.use('trk_steel', [0, 500], true); }
  i.signs.panel(b, `jel${ref}`, 0, 2.62, 0.09, 0.4, 0.28, txt(ref, '#f1efe8', '#111', '#111'), { ppm: 160, range: [0, 160] }); b.color(1);
}
/** Csúszó ütközőbak (B: Örs 2019-es és Gödöllő 2023-as fotó): szürke acélkeret két ferde támmal, kerek fehér tárcsa, vágányszám. A vonat a -Z oldalon áll. */
function buffer(b: MeshBuilder, i: LayerInput, num: string, god: boolean): void {
  const g = 0x868d8f, y = 0.95; b.use('trk_steel', [0, 300], true).hex(g);
  for (const s of [-1, 1]) { const x = s * G2, pr: [number, number][] = [[-0.06, -0.09], [0.06, -0.09], [0.06, 0.09], [-0.06, 0.09]]; b.sweep(pr, [[x, 0.08, 1.35], [s * 0.62, y - 0.05, -0.25]]).sweep(pr, [[x, 0.08, -1.0], [s * 0.62, y - 0.05, -0.3]]); b.box(x, 0, 0.15, 0.13, 0.1, 2.7); if (!god) { b.hex(0x5c6264).box(s * 0.36, y - 0.13, -0.36, 0.34, 0.3, 0.32).hex(0xb8bdbd).cyl([s * 0.36, y + 0.02, -0.52], [s * 0.36, y + 0.02, -0.56], 0.12, 0.12, 14).cyl([s * 0.36, y + 0.02, -0.2], [s * 0.36, y + 0.02, -0.16], 0.12, 0.12, 14).hex(g); } }
  b.box(0, y - 0.12, -0.3, 1.75, 0.26, 0.09).box(0, 0.12, 0.9, 1.5, 0.12, 0.12).box(0, 0.12, -0.75, 1.5, 0.1, 0.1); if (god) b.hex(0x2d3133).box(0, y - 0.02, -0.38, 0.45, 0.3, 0.16);
  b.hex(0xe4e4de); const r = god ? 0.36 : 0.3, cy = y + 0.36 + r * 0.6; b.cyl([0, cy, -0.32], [0, cy, -0.29], r, r, 24).hex(g).cyl([-0.18, y, -0.3], [-0.18, cy, -0.3], 0.02, 0.02, 6).cyl([0.18, y, -0.3], [0.18, cy, -0.3], 0.02, 0.02, 6);
  if (num) for (const f of [0, Math.PI]) b.at(0, 0, -0.3, () => i.signs.panel(b, `utk${num}`, 0, y + 0.13, 0.09, 0.34, 0.42, txt(num, '#eceae2', '#151515', '#8c8c86'), { ppm: 260, range: [0, 160] }), f); b.color(1);
}
/** Egyszerű földelt bak mellékvágány végén (C). */
function simple(b: MeshBuilder): void { b.use('trk_wood', [0, 250], true).color(0.7).box(0, 0.7, 0, 2.4, 0.28, 0.25); b.use('trk_steel', [0, 250], true).hex(0x5d4a3e); for (const s of [-1, 1]) b.sweep([[-0.05, -0.05], [0.05, -0.05], [0.05, 0.05], [-0.05, 0.05]], [[s * G2, 0, 1.3], [s * G2, 0.75, 0.15]]).box(s * G2, -0.1, 0, 0.12, 1.1, 0.12); b.hex(0xc8362b).box(0, 1.0, 0, 0.5, 0.3, 0.03); b.color(1); }
