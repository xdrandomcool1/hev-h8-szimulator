// Menü, vezetési adatok, súgó, névjegy. Csak DOM, játéklogika nélkül.
import './style.css';
import type { StationData, TrackId } from '../core/types.ts';
import type { Simulation, StartOptions } from '../sim/contract.ts';
import { KEYS } from './keys.ts';

const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const hm = (t: number): string => `${String(Math.floor(t / 3600) % 24).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`;
export interface Credit { file: string; title: string; author: string; license: string; page: string; use?: string }

export class Ui {
  private root: HTMLElement; private menu: HTMLElement | null = null; private hud = el('div', 'hud'); private toastEl: HTMLElement | null = null; private toastT = 0; private sheet: HTMLElement | null = null; private tipEl = el('div', 'tip'); private loadEl: HTMLElement | null = null;
  private f: Record<string, HTMLElement> = {}; hudOn = true; onClose: () => void = () => {};
  constructor(root: HTMLElement) {
    this.root = root; this.hud.hidden = true; this.tipEl.hidden = true; root.append(this.hud, this.tipEl);
    for (const k of ['v', 'next', 'dist', 'time', 'notch']) { this.f[k] = el(k === 'next' ? 'strong' : 'div', k === 'v' ? 'v n' : 'n'); this.hud.append(this.f[k]); }
  }
  get menuOpen(): boolean { return !!this.menu; }
  loading(text: string | null): void { if (!text) { this.loadEl?.remove(); this.loadEl = null; return; } if (!this.loadEl) this.root.append((this.loadEl = el('div', 'load'))); this.loadEl.textContent = text; }

  showMenu(stations: StationData[], o: StartOptions, start: (o: StartOptions) => void, running: boolean): void {
    this.closeMenu(); const m = (this.menu = el('div', 'menu')), strip = el('section', 'strip'), opts = el('section', 'opts'), s = { ...o };
    const head = el('div'); const h1 = el('h1'); h1.append(el('b', '', 'H8'), 'HÉV'); head.append(h1); const sub = el('p', 'sub', 'Örs vezér tere – Gödöllő, 24,7 km, 20 megálló, LEW MXA'); opts.append(head, sub);
    const h2 = el('h2'), list = el('ul', 'stops'); strip.append(h2, list);
    const draw = () => {
      h2.textContent = s.dir === 'out' ? 'Honnan induljon Gödöllő felé?' : 'Honnan induljon Örs vezér tere felé?'; list.replaceChildren();
      const last = s.dir === 'out' ? stations.length - 1 : 0; if (s.station === last) s.station = s.dir === 'out' ? 0 : stations.length - 1;
      for (const st of s.dir === 'out' ? stations : [...stations].reverse()) {
        const li = el('li'), b = el('button'); b.type = 'button'; b.disabled = st.index === last; b.setAttribute('aria-pressed', String(st.index === s.station)); b.append(el('i'), el('span', '', st.name), el('em', '', `${(st.out.s / 1000).toFixed(1).replace('.', ',')} km`)); b.onclick = () => { s.station = st.index; draw(); }; li.append(b); list.append(li);
      }
    };
    const seg = <T extends string | number | boolean>(label: string, items: [T, string][], get: () => T, set: (v: T) => void) => { const f = el('div', 'field'), g = el('div', 'seg'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label); f.append(el('span', '', label), g); const up = () => [...g.children].forEach((c, i) => c.setAttribute('aria-pressed', String(items[i][0] === get()))); for (const [v, t] of items) { const b = el('button', '', t); b.type = 'button'; b.onclick = () => { set(v); up(); draw(); }; g.append(b); } up(); opts.append(f); };
    seg<TrackId>('Irány', [['out', 'Gödöllő felé'], ['in', 'Örs felé']], () => s.dir, (v) => { if (v !== s.dir) s.station = v === 'out' ? 0 : stations.length - 1; s.dir = v; });
    seg<1 | 2>('Szerelvény', [[1, 'Kisegység (3 kocsi)'], [2, 'Nagyegység (6 kocsi)']], () => s.units, (v) => { s.units = v; });
    seg<'turquoise' | 'dark'>('Festés', [['turquoise', 'Türkizzöld'], ['dark', 'Sötétzöld']], () => s.livery, (v) => { s.livery = v; });
    seg<boolean>('Vezetés', [[false, 'Én vezetek'], [true, 'Automata vezet']], () => s.auto, (v) => { s.auto = v; });
    seg<StartOptions['day']>('Menetrend', [['weekday', 'Hétköznap'], ['saturday', 'Szombat'], ['sunday', 'Vasárnap']], () => s.day, (v) => { s.day = v; });
    const tf = el('div', 'field'), row = el('div', 'row'), r = el('input'), out = el('output'); r.type = 'range'; r.min = '4.5'; r.max = '23.5'; r.step = '0.25'; r.value = String(s.timeOfDay / 3600); r.id = 'ido'; const l = el('label', '', 'Indulás ideje'); l.htmlFor = 'ido'; const ut = () => { s.timeOfDay = +r.value * 3600; out.textContent = hm(s.timeOfDay); }; r.oninput = ut; ut(); row.append(r, out); tf.append(l, row); opts.append(tf);
    const go = el('button', 'go', 'Indulás'); go.type = 'button'; go.onclick = () => { this.closeMenu(); start(s); }; opts.append(go);
    const b = el('div', 'row'); if (running) { const c = el('button', 'ghost', 'Vissza a vezetéshez'); c.onclick = () => { this.closeMenu(); this.onClose(); }; b.append(c); } const he = el('button', 'ghost', 'Kezelés'), ab = el('button', 'ghost', 'Névjegy'); he.onclick = () => this.help(); ab.onclick = () => void this.about(); b.append(he, ab); opts.append(b);
    draw(); m.append(strip, opts); this.root.append(m); this.hud.hidden = true; go.focus({ preventScroll: true });
  }
  closeMenu(): void { this.menu?.remove(); this.menu = null; }
  private open(title: string): HTMLElement { this.sheet?.remove(); const s = (this.sheet = el('section', 'sheet')), x = el('button', 'x', 'Bezárás'); x.onclick = () => this.closeSheet(); s.append(x, el('h2', '', title)); this.root.append(s); return s; }
  closeSheet(): boolean { const had = !!this.sheet; this.sheet?.remove(); this.sheet = null; return had; }
  help(): void {
    if (this.sheet) { this.closeSheet(); return; }
    const s = this.open('Kezelés'), t = el('table'); s.append(el('p', '', 'Minden kezelőszerv egérrel is mozgatható a fülkében. Körbenézés: húzás a bal gombbal, nagyítás: görgő.'));
    s.append(el('h3', '', 'Elindulás'), el('p', '', 'Zárd az ajtókat (K), oldd a rögzítőféket (P) és a légféket (T, „Menet” állásig), tedd a villát X-re, majd tolatóra vagy sorosra (D), és tartsd nyomva a menetgombot (W). Fékezés: engedd el a menetgombot (S), majd villamos fék (F); megálláshoz és tartáshoz a Knorr-légfék (G).'));
    for (const k of KEYS) { const r = el('tr'), a = el('td'); a.append(el('kbd', '', k.key)); r.append(a, el('td', '', k.what)); t.append(r); } s.append(el('h3', '', 'Billentyűk'), t);
  }
  async about(): Promise<void> {
    const s = this.open('Névjegy'); s.append(el('p', '', 'Magáncélú szimulátor a budapesti H8-as HÉV vonaláról. Nem a BKK, a BKV vagy a MÁV-HÉV terméke.'));
    const p = (h: string, html: string) => { s.append(el('h3', '', h)); const q = el('p'); q.innerHTML = html; s.append(q); };
    p('Térkép', '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap közreműködők</a>, ODbL 1.0');
    p('Domborzat', 'Copernicus DEM GLO-30. © DLR e.V. 2010–2014 és © Airbus Defence and Space GmbH 2014–2018, az Európai Unió és az ESA Copernicus programjában; minden jog fenntartva.');
    p('Menetrend', 'BKK Budapesti Közlekedési Központ, GTFS-menetrend.'); p('Szoftver', 'three.js (MIT)');
    s.append(el('h3', '', 'Fotók'), el('p', '', 'A modellek a Wikimedia Commons alábbi képei alapján készültek. A „textúra” jelölésű képek részletei a játékban is megjelennek.'));
    try { const c = (await (await fetch(new URL('data/credits.json', document.baseURI))).json()) as Credit[], t = el('table'); for (const x of c) { const r = el('tr'), a = el('td'), k = el('a', '', x.title); k.href = x.page; k.target = '_blank'; k.rel = 'noopener'; a.append(k); r.append(a, el('td', '', `${x.author}, ${x.license}${x.use === 'texture' ? ', textúra' : ''}`)); t.append(r); } s.append(t); } catch { s.append(el('p', '', 'A fotólista nem tölthető be.')); }
  }
  tip(text: string | null, x = 0, y = 0): void { this.tipEl.hidden = !text; if (text) { if (this.tipEl.textContent !== text) this.tipEl.textContent = text; this.tipEl.style.left = `${x}px`; this.tipEl.style.top = `${y}px`; } }
  toast(text: string, level: 'info' | 'warn' | 'error' = 'info'): void { this.toastEl?.remove(); this.toastEl = el('div', `toast ${level}`, text); this.toastEl.setAttribute('role', 'status'); this.root.append(this.toastEl); clearTimeout(this.toastT); this.toastT = window.setTimeout(() => { this.toastEl?.remove(); this.toastEl = null; }, 5000); }
  private lastHud = 0;
  update(sim: Simulation, stations: StationData[], now: number): void {
    this.hud.hidden = !this.hudOn || this.menuOpen; if (this.hud.hidden || now - this.lastHud < 120) return; this.lastHud = now;
    const i = sim.indicators, set = (k: string, t: string) => { if (this.f[k].textContent !== t) this.f[k].textContent = t; };
    set('v', `${Math.round(i.speedKmh)} km/h`); this.f.v.classList.toggle('over', i.speedKmh > i.speedLimitKmh + 2);
    set('next', stations[sim.nextStation]?.name ?? ''); const d = sim.distanceToStop; set('dist', d >= 1000 ? `${(d / 1000).toFixed(1).replace('.', ',')} km a megállóig` : `${Math.round(Math.abs(d))} m ${d < -1 ? 'túlfutás' : 'a megállóig'}`);
    set('time', `${hm(sim.time)} · korlát ${i.speedLimitKmh} km/h${sim.auto ? ' · automata' : ''}`); set('notch', i.mode === '0' ? `légfék ${i.brakeCylinder.toFixed(1).replace('.', ',')} bar` : `${i.mode === 'villamosfék' ? 'villamos fék' : i.mode} ${i.notch}. · ${Math.round(Math.abs(i.motorCurrent || i.brakeCurrent))} A`);
  }
}
