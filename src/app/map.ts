// Térképek: a vonal sávja (megállók, vonatok) és az északra tájolt térkép. Csak rajzol, állapotot nem módosít.
import type { TrackNetwork } from '../core/track.ts';
import type { StationData, TrackId, TrainPose } from '../core/types.ts';
import type { Simulation } from '../sim/contract.ts';

export const LINE = '#e5427f', PAPER = '#f3f1e8', OUT = '#4fd0a5', IN = '#ffbe55', ME = '#ffffff';
const F = '"Helvetica Neue",Helvetica,Arial,sans-serif';
export interface MapState { net: TrackNetwork; stations: StationData[]; dir: TrackId; sim: Simulation }
/** Egy vonat km-e, a két vágány közös tengelyén. */
export const kmOf = (net: TrackNetwork, t: TrainPose): number => net.toKm(t.track, t.s);

function fit(c: HTMLCanvasElement): { g: CanvasRenderingContext2D; w: number; h: number } { const r = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const g = c.getContext('2d')!; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h }; }

/** Vízszintes vonalsáv. Mindig balról jobbra halad a saját vonat. */
export function drawStrip(c: HTMLCanvasElement, m: MapState, t: number): void {
  const { g, w } = fit(c), n = m.stations.length, L = m.net.out.length, pad = 26, y = 34, fwd = m.dir === 'out', X = (km: number) => pad + (fwd ? km / L : 1 - km / L) * (w - 2 * pad), me = kmOf(m.net, m.sim.player), next = m.sim.nextStation;
  g.lineCap = 'round'; g.lineWidth = 6; g.strokeStyle = '#ffffff30'; g.beginPath(); g.moveTo(X(fwd ? 0 : L), y); g.lineTo(X(fwd ? L : 0), y); g.stroke(); g.strokeStyle = LINE; g.beginPath(); g.moveTo(X(me), y); g.lineTo(X(fwd ? L : 0), y); g.stroke();
  for (let i = 0; i < n; i++) { const x = X(m.stations[i].out.s), past = fwd ? i < next : i > next, on = i === next; g.beginPath(); g.arc(x, y, on ? 7 + Math.sin(t * 4) * 1.2 : 4.6, 0, 7); g.fillStyle = on ? '#fff' : past ? '#8b9691' : PAPER; g.fill(); g.lineWidth = 2.4; g.strokeStyle = past ? '#46524c' : LINE; g.stroke(); }
  // feliratok: a következő három megálló és a végállomás, egymást nem takarva
  const step = fwd ? 1 : -1, end = fwd ? n - 1 : 0; let edge = 0; g.textBaseline = 'top';
  const label = (i: number, big: boolean) => { g.font = `${big ? 700 : 500} ${big ? 14 : 12}px ${F}`; const s = m.stations[i].name, tw = g.measureText(s).width; let x = X(m.stations[i].out.s) - tw / 2; x = Math.max(edge, Math.min(w - tw - 4, x)); if (!big && (x + tw > w - 2 || (i !== end && x + tw > endX - 12))) return; g.fillStyle = big ? '#fff' : '#ffffffb0'; g.fillText(s, x, y + 14); edge = x + tw + 14; };
  g.font = `500 12px ${F}`; const endX = next === end ? w : w - g.measureText(m.stations[end].name).width - 6; label(next, true); for (let k = 1; k <= 2; k++) { const i = next + step * k; if (i !== end && i >= 0 && i < n) label(i, false); } if (next !== end) label(end, false);
  // többi vonat: felül a velünk egy irányba, alul a szembe jövők
  for (const p of m.sim.traffic) { const x = X(kmOf(m.net, p)), same = p.track === m.dir, yy = same ? y - 15 : y - 15, d = same ? 1 : -1; g.fillStyle = p.track === 'out' ? OUT : IN; g.beginPath(); g.moveTo(x + 7 * d, yy); g.lineTo(x - 5 * d, yy - 5); g.lineTo(x - 5 * d, yy + 5); g.fill(); }
  const x = X(me); g.fillStyle = ME; g.strokeStyle = '#0b1511'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 10, y); g.lineTo(x - 7, y - 8); g.lineTo(x - 7, y + 8); g.closePath(); g.fill(); g.stroke();
}

export interface Hit { x: number; y: number; text: string }
/** Északra tájolt térkép; big: a teljes vonal, különben a vonat körüli ±900 m. */
export function drawMap(c: HTMLCanvasElement, m: MapState, big: boolean, t: number): Hit[] {
  const { g, w, h } = fit(c), hits: Hit[] = [], P = m.net.out.data, me = m.net.path(m.sim.player.track).at(m.sim.player.s); let cx = me.x, cy = me.y, k = Math.min(w, h) / 1800;
  if (big) { let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (let i = 0; i < P.x.length; i += 40) { a = Math.min(a, P.x[i]); b = Math.max(b, P.x[i]); d = Math.min(d, P.y[i]); e = Math.max(e, P.y[i]); } k = Math.min((w - 330) / (b - a), (h - 130) / (e - d)); cx = (a + b) / 2; cy = (d + e) / 2; }
  const S = (x: number, y: number): [number, number] => [w / 2 + (x - cx) * k, h / 2 - (y - cy) * k];
  const line = (p: { x: number[]; y: number[] }, step: number, width: number, color: string) => { g.lineWidth = width; g.strokeStyle = color; g.lineJoin = g.lineCap = 'round'; g.beginPath(); let pen = false; for (let i = 0; i < p.x.length; i += step) { const [x, y] = S(p.x[i], p.y[i]); if (!big && (x < -60 || y < -60 || x > w + 60 || y > h + 60)) { pen = false; continue; } if (pen) g.lineTo(x, y); else { g.moveTo(x, y); pen = true; } } g.stroke(); };
  if (!big) for (const a of m.net.aux) line(a, 1, 1.2, '#ffffff38'); line(m.net.in.data, big ? 30 : 8, big ? 5 : 3, big ? LINE : '#ff9cc0'); if (!big) line(P, 8, 3, LINE);
  for (const q of m.net.crossings) { if (q.kind !== 'road') continue; const [x, y] = S(q.x, q.y); if (x < 0 || y < 0 || x > w || y > h) continue; const s = m.sim.crossing(q.node), shut = s.warning || s.barrier > 0.04; if (big && !shut) continue; g.fillStyle = shut ? (t % 1 < 0.5 ? '#ff3b2f' : '#8a1c16') : '#ffffff90'; g.fillRect(x - 2.5, y - 2.5, 5, 5); }
  g.textBaseline = 'middle'; for (const s of m.stations) { const [x, y] = S(s.out.x, s.out.y); if (x < -40 || y < -20 || x > w + 40 || y > h + 20) continue; const on = s.index === m.sim.nextStation; g.beginPath(); g.arc(x, y, on ? 7 : 5, 0, 7); g.fillStyle = on ? '#fff' : '#10201a'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = on ? LINE : PAPER; g.stroke(); g.font = `${on ? 700 : 500} ${big ? 13 : 12}px ${F}`; g.lineWidth = 3.5; g.strokeStyle = '#0b1511'; g.fillStyle = on ? '#fff' : '#ffffffd0'; const L = big && (s.index === 17 || s.index === 14 || (s.index % 2 === 1 && s.index < 14)), tw = g.measureText(s.name).width, tx = L ? x - tw - 11 : x + 11, ty = big ? y + (s.index === 19 ? 14 : s.index === 18 ? -6 : s.index === 16 ? 22 : s.index === 15 ? -14 : L ? -9 : 9) : y; g.strokeText(s.name, tx, ty); g.fillText(s.name, tx, ty); }
  const mark = (p: TrainPose, color: string, r: number) => { const q = m.net.path(p.track).at(p.s), [x, y] = S(q.x, q.y); if (x < -9 || y < -9 || x > w + 9 || y > h + 9) return null; g.save(); g.translate(x, y); g.rotate(-q.heading); g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.75, -r * 0.72); g.lineTo(-r * 0.75, r * 0.72); g.closePath(); g.fillStyle = color; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0b1511'; g.stroke(); g.restore(); return [x, y] as const; };
  for (const p of m.sim.traffic) { const q = mark(p, p.track === 'out' ? OUT : IN, big ? 9 : 8); if (q) hits.push({ x: q[0], y: q[1], text: `${p.id.slice(0, 2)} ${p.destination} felé · ${Math.round(p.speed * 3.6)} km/h` }); }
  mark(m.sim.player, ME, 11); return hits;
}
/** Hol jár egy vonat, szavakkal. */
export function whereIs(m: MapState, p: TrainPose): string { const s = m.net.path(p.track).data.stops, near = s.findIndex((q) => Math.abs(q - p.s) < 60); if (near >= 0 && p.speed < 1) return `${m.stations[near].name} megállóban`; const o = p.track === 'out', i = o ? s.findIndex((q) => q > p.s) : s.length - 1 - [...s].reverse().findIndex((q) => q > p.s); return i > 0 || !o ? `${m.stations[Math.max(0, Math.min(s.length - 1, i))].name} felé közeledik` : 'úton'; }
