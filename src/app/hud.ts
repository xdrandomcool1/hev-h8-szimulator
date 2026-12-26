// Vezetés közbeni kijelző: sebesség, teendő, vonalsáv, térkép, egyszerű kar. Csak DOM és rajz.
import type { StationData, TrackId } from '../core/types.ts';
import type { TrackNetwork } from '../core/track.ts';
import type { Simulation } from '../sim/contract.ts';
import type { Advice } from './coach.ts';
import { type EasyDriver, HANDLE_MAX, HANDLE_MIN, HANDLE_NAMES } from './easy.ts';
import { drawMap, drawStrip, type Hit, IN, type MapState, OUT, whereIs } from './map.ts';
import type { Service } from './service.ts';

const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const put = (e: HTMLElement, t: string): void => { if (e.textContent !== t) e.textContent = t; };
export const hm = (t: number): string => `${String(Math.floor(t / 3600) % 24).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`;
export const metres = (d: number): string => (d >= 1000 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(d)} m`);
export interface HudState { sim: Simulation; stations: StationData[]; net: TrackNetwork; dir: TrackId; advice: Advice; easy: EasyDriver | null; service: Service; signal: { text: string; aspect: string } | null }
export interface HudActions { handle(d: number): void; doors(): void; horn(on: boolean): void; mode(): void; map(): void }

export class Hud {
  readonly root = el('div', 'hud2'); private sp = el('div', 'speed'); private v = el('b'); private lim = el('span', 'limit'); private bar = el('i'); private clock = el('div', 'clock'); private late = el('span', 'late'); private pts = el('span', 'pts'); private sig = el('div', 'sig');
  private strip = el('div', 'linebox'); private stripC = el('canvas'); private nextName = el('strong'); private nextInfo = el('span');
  private coach = el('div', 'coach'); private ck = el('kbd'); private ct = el('b'); private cd = el('p'); private steps = el('ol'); private urge = el('i');
  private mapBox = el('div', 'mapbox'); private mapC = el('canvas'); private list = el('ul', 'trains'); private tip = el('div', 'maptip'); private hits: Hit[] = []; big = false;
  private lever = el('div', 'lever'); private rungs: HTMLElement[] = []; private hname = el('div', 'hname'); private door = el('button', 'door'); private lastFast = 0; private lastMap = 0; private stepKey = '';
  constructor(a: HudActions) {
    const u = el('small', '', 'km/h'), g = el('div', 'gauge'); g.append(this.bar); const row = el('div', 'r1'); row.append(this.v, u, this.lim); const r2 = el('div', 'r2'); r2.append(this.clock, this.late, this.pts); this.sig.hidden = true; this.sp.append(row, g, r2, this.sig);
    const h = el('div', 'nexthead'); h.append(this.nextName, this.nextInfo); this.stripC.setAttribute('role', 'img'); this.stripC.setAttribute('aria-label', 'A vonal megállói és a közlekedő vonatok'); this.strip.append(h, this.stripC);
    const head = el('div', 'chead'); head.append(this.ck, this.ct); const ub = el('div', 'urge'); ub.append(this.urge); this.coach.append(head, this.cd, this.steps, ub); this.coach.setAttribute('role', 'status');
    const mb = el('button', 'mapbtn', 'Nagyítás'); mb.type = 'button'; mb.title = 'Tab'; mb.onclick = () => a.map(); const key = el('div', 'mapkey'); const dot = (c: string, t: string) => { const s = el('span', '', t), i = el('i'); i.style.background = c; s.prepend(i); return s; }; key.append(dot('#fff', 'te'), dot(OUT, 'Gödöllő felé'), dot(IN, 'Örs felé')); this.mapBox.append(this.mapC, key, mb, this.list, this.tip); this.mapC.onpointermove = (e) => { const q = this.hits.find((t) => Math.hypot(t.x - e.offsetX, t.y - e.offsetY) < 14); this.tip.hidden = !q; if (q) { this.tip.textContent = q.text; this.tip.style.left = `${Math.min(q.x + 12, this.mapC.clientWidth - 180)}px`; this.tip.style.top = `${q.y + 10}px`; } }; this.mapC.onpointerleave = () => { this.tip.hidden = true; }; this.tip.hidden = true;
    const up = el('button', 'lv', '▲'), dn = el('button', 'lv', '▼'); up.type = dn.type = 'button'; up.title = 'Gáz (W vagy ↑)'; dn.title = 'Fék (S vagy ↓)'; up.setAttribute('aria-label', 'Gáz'); dn.setAttribute('aria-label', 'Fék'); up.onclick = () => a.handle(1); dn.onclick = () => a.handle(-1); const col = el('div', 'rungs'); for (let k = HANDLE_MAX; k > HANDLE_MIN; k--) { const r = el('i', k > 0 ? 'g' : k < 0 ? 'b' : 'n'); this.rungs.push(r); col.append(r); }
    this.door.type = 'button'; this.door.onclick = () => a.doors(); const horn = el('button', 'horn', 'Kürt'); horn.type = 'button'; horn.onpointerdown = () => a.horn(true); horn.onpointerup = horn.onpointerleave = () => a.horn(false); const side = el('div', 'lside'); side.append(this.hname, this.door, horn); const mid = el('div', 'lcol'); mid.append(up, col, dn); this.lever.append(mid, side);
    this.root.append(this.sp, this.strip, this.coach, this.mapBox, this.lever); this.root.hidden = true;
  }
  setBig(on: boolean): void { this.big = on; this.mapBox.classList.toggle('big', on); this.root.classList.toggle('bigmap', on); this.lastMap = 0; (this.mapBox.querySelector('.mapbtn') as HTMLElement).textContent = on ? 'Kicsinyítés' : 'Nagyítás'; }
  update(s: HudState, now: number): void {
    if (now - this.lastFast < 90) return; this.lastFast = now; const { sim, advice: a } = s, i = sim.indicators, v = i.speedKmh, over = v > i.speedLimitKmh + 2;
    put(this.v, String(Math.round(v))); put(this.lim, String(i.speedLimitKmh)); this.sp.classList.toggle('over', over); this.bar.style.width = `${Math.min(100, (v / 70) * 100)}%`; put(this.clock, hm(sim.time)); const late = Math.round(s.service.delay(sim) / 60); put(this.late, Math.abs(late) < 1 ? 'menetrend szerint' : late > 0 ? `${late} perc késés` : `${-late} perccel korábban`); this.late.classList.toggle('bad', late >= 2); put(this.pts, `${Math.round(s.service.score)} pont`); this.sig.hidden = !s.signal; if (s.signal) { put(this.sig, `Jelző: ${s.signal.text}`); this.sig.dataset.a = s.signal.aspect; } this.coach.style.top = innerWidth > 1080 ? `${this.sp.offsetTop + this.sp.offsetHeight + 12}px` : '';
    const n = s.stations[sim.nextStation], d = sim.distanceToStop; put(this.nextName, n.name); put(this.nextInfo, d < -1 ? `${Math.round(-d)} m túlfutás` : `${metres(Math.max(0, d))} · ${hm(s.service.planned(n.index))} · ${s.service.onboard} utas`);
    this.coach.dataset.kind = a.kind; put(this.ct, a.title); put(this.cd, a.detail); this.ck.hidden = !a.key; if (a.key) put(this.ck, a.key); this.urge.style.width = `${Math.round(a.urge * 100)}%`; const sk = JSON.stringify(a.steps ?? 0); if (sk !== this.stepKey) { this.stepKey = sk; this.steps.replaceChildren(...(a.steps ?? []).map((q) => { const li = el('li', q.done ? 'ok' : ''); li.append(el('span', '', q.text)); if (q.key) li.append(el('kbd', '', q.key)); return li; })); }
    this.lever.hidden = !s.easy; if (s.easy) { const e = s.easy; this.rungs.forEach((r, k) => { const q = HANDLE_MAX - k; r.classList.toggle('on', q === e.handle || (q > 0 && q < e.handle) || (q < 0 && q > e.handle)); }); put(this.hname, e.reversing ? 'Tolatás' : e.limiting && e.handle >= 0 ? `${HANDLE_NAMES[e.handle]}, korlát fog` : HANDLE_NAMES[e.handle]); const open = !i.lamps.ajto_zarva; put(this.door, open ? 'Ajtók zárása' : 'Ajtók nyitása'); this.door.classList.toggle('open', open); }
    const m: MapState = { net: s.net, stations: s.stations, dir: s.dir, sim }; drawStrip(this.stripC, m, now / 1000);
    if (now - this.lastMap > (this.big ? 180 : 240)) { this.lastMap = now; this.hits = drawMap(this.mapC, m, this.big, now / 1000); if (this.big) this.list.replaceChildren(el('li', 'cap', `Most a vonalon: ${sim.traffic.length + 1} vonat`), ...sim.traffic.map((t) => { const li = el('li'), q = el('i'); q.style.background = t.track === 'out' ? OUT : IN; li.append(q, el('b', '', `${t.id.slice(0, 2)} → ${t.destination}`), el('span', '', `${whereIs(m, t)}, ${Math.round(t.speed * 3.6)} km/h`)); return li; })); }
  }
}
