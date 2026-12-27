// Menü, vezetési adatok, súgó, névjegy. Csak DOM, játéklogika nélkül.
import './style.css';
import type { StationData, TrackId } from '../core/types.ts';
import type { StartOptions } from '../sim/contract.ts';
import { WEATHER, type WeatherKind } from '../render/weather.ts';
import { hm } from './hud.ts';
import { EASY_KEYS, KEYS } from './keys.ts';
import { PAD_HELP } from './pad.ts';
import type { Service } from './service.ts';

declare const __APP_VERSION__: string;
const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
/** A menü választásai a szimuláción túl. */
export interface Prefs { drive: 'easy' | 'real' | 'auto'; weather: WeatherKind; coach: boolean; voice: boolean; volume: number; /** a kocsi rugózása és dülöngélése */ motion: boolean; quality: 'auto' | 'low' | 'medium' | 'high' }
export const DEFAULT_PREFS: Prefs = { drive: 'easy', weather: 'clear', coach: true, voice: true, volume: 0.8, motion: true, quality: 'auto' };
export interface Credit { file: string; title: string; author: string; license: string; page: string; use?: string }

const NOTE: Record<Prefs['drive'], string> = { easy: 'Egy kar a gáz és a fék, egy gomb az ajtó. A sebességkorlátra a vonat is figyel.', real: 'Villa, menetgomb, villamos fék és Knorr-légfék külön kezelve, mint a valódi MXA-n.', auto: 'A vonat magától megy, te nézelődsz. Az 5-ös gombbal bármikor átveheted.' };

export class Ui {
  private root: HTMLElement; private menu: HTMLElement | null = null; private toastEl: HTMLElement | null = null; private toastT = 0; private sheet: HTMLElement | null = null; private tipEl = el('div', 'tip'); private loadEl: HTMLElement | null = null; private pauseEl: HTMLElement | null = null;
  onClose: () => void = () => {}; /** a grafikai szint váltásához a megjelenítőt újra kell indítani */ onQuality: (p: Prefs) => void = () => {};
  constructor(root: HTMLElement) {
    this.root = root; this.tipEl.hidden = true; root.append(this.tipEl);
  }
  get menuOpen(): boolean { return !!this.menu; }
  /** töltőképernyő; part: 0..1 */
  loading(text: string | null, part = 0): void {
    if (!text) { this.loadEl?.remove(); this.loadEl = null; return; }
    if (!this.loadEl) { const l = (this.loadEl = el('div', 'load')), h = el('h1'), bar = el('div', 'bar'), i = el('i'); h.append(el('b', '', 'H8'), 'HÉV'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', 'Betöltés'); bar.append(i); l.append(h, el('p'), bar); this.root.append(l); }
    this.loadEl.querySelector('p')!.textContent = text; const b = this.loadEl.querySelector<HTMLElement>('.bar')!; b.setAttribute('aria-valuenow', String(Math.round(part * 100))); (b.firstElementChild as HTMLElement).style.width = `${Math.round(part * 100)}%`;
  }
  /** Szünet a játék fölött; null: eltűnik. */
  pause(resume: (() => void) | null, why = ''): void {
    this.pauseEl?.remove(); this.pauseEl = null; if (!resume) return; const p = (this.pauseEl = el('div', 'pause')), b = el('button', 'go', 'Folytatás'); b.type = 'button'; b.onclick = resume; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Szünet'); p.append(el('h2', '', 'Szünet')); if (why) p.append(el('p', '', why)); p.append(b); this.root.append(p); b.focus({ preventScroll: true });
  }
  get pausedShown(): boolean { return !!this.pauseEl; }
  /** Végzetes hiba (elveszett grafikus kapcsolat, indítási hiba): magyarázat és újraindítás. */
  fatal(title: string, text: string): void {
    this.loading(null); this.pause(null); this.closeMenu(); this.closeSheet(); const f = el('div', 'fatal'), b = el('button', 'go', 'Újraindítás'); b.type = 'button'; b.onclick = () => location.reload(); f.setAttribute('role', 'alert'); f.append(el('h2', '', title), el('p', '', text), b); this.root.prepend(f); b.focus({ preventScroll: true });
  }

  showMenu(stations: StationData[], o: StartOptions, p: Prefs, start: (o: StartOptions, p: Prefs) => void, running: boolean, saved?: { text: string; go: () => void } | null): void {
    this.closeMenu(); const m = (this.menu = el('div', 'menu')), strip = el('section', 'strip'), opts = el('section', 'opts'), s = { ...o }, q = { ...p };
    const head = el('div'); const h1 = el('h1'); h1.append(el('b', '', 'H8'), 'HÉV'); head.append(h1); const sub = el('p', 'sub', 'Örs vezér tere – Gödöllő, 24,7 km, 20 megálló, LEW MXA'); opts.append(head, sub);
    if (saved && !running) { const c = el('div', 'resume'), b = el('button', 'go2', 'Folytatás'); b.type = 'button'; b.onclick = () => { this.closeMenu(); saved.go(); }; const t = el('div'); t.append(el('strong', '', 'Félbehagyott menet'), el('span', '', saved.text)); c.append(t, b); opts.append(c); }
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
    seg<Prefs['drive']>('Vezetés', [['easy', 'Egyszerű'], ['real', 'Valódi fülke'], ['auto', 'Automata']], () => q.drive, (v) => { q.drive = v; note.textContent = NOTE[v]; }); const note = el('p', 'note', NOTE[q.drive]); opts.append(note);
    seg<WeatherKind>('Időjárás', (Object.keys(WEATHER) as WeatherKind[]).map((k) => [k, WEATHER[k].name]), () => q.weather, (v) => { q.weather = v; });
    seg<StartOptions['day']>('Menetrend', [['weekday', 'Hétköznap'], ['saturday', 'Szombat'], ['sunday', 'Vasárnap']], () => s.day, (v) => { s.day = v; });
    const tf = el('div', 'field'), row = el('div', 'row'), r = el('input'), out = el('output'); r.type = 'range'; r.min = '4.5'; r.max = '23.5'; r.step = '0.25'; r.value = String(s.timeOfDay / 3600); r.id = 'ido'; const l = el('label', '', 'Indulás ideje'); l.htmlFor = 'ido'; const ut = () => { s.timeOfDay = +r.value * 3600; out.textContent = hm(s.timeOfDay); }; r.oninput = ut; ut(); row.append(r, out); tf.append(l, row); opts.append(tf);
    seg<boolean>('Tanácsadó', [[true, 'Írja ki a teendőt'], [false, 'Nem kell']], () => q.coach, (v) => { q.coach = v; }); seg<boolean>('Megállóbemondás', [[true, 'Be'], [false, 'Ki']], () => q.voice, (v) => { q.voice = v; });
    seg<boolean>('Kocsimozgás', [[true, 'Be'], [false, 'Ki']], () => q.motion, (v) => { q.motion = v; });
    seg<Prefs['quality']>('Grafika', [['auto', 'Automatikus'], ['low', 'Alacsony'], ['medium', 'Közepes'], ['high', 'Magas']], () => q.quality, (v) => { const ch = v !== p.quality; q.quality = v; if (ch) this.onQuality({ ...q }); });
    { const f = el('div', 'field'), w = el('div', 'row'), i = el('input'), lb = el('label', '', 'Hangerő'); lb.htmlFor = 'hangero'; i.id = 'hangero'; i.type = 'range'; i.min = '0'; i.max = '1'; i.step = '0.05'; i.value = String(q.volume); i.oninput = () => { q.volume = +i.value; }; w.append(i); f.append(lb, w); opts.append(f); }
    const go = el('button', 'go', 'Indulás'); go.type = 'button'; go.onclick = () => { this.closeMenu(); start({ ...s, auto: q.drive === 'auto', wet: q.weather === 'rain' }, q); }; opts.append(go);
    const b = el('div', 'row'); if (running) { const c = el('button', 'ghost', 'Vissza a vezetéshez'); c.onclick = () => { this.closeMenu(); this.onClose(); }; b.append(c); } const he = el('button', 'ghost', 'Kezelés'), ab = el('button', 'ghost', 'Névjegy'); he.onclick = () => this.help(); ab.onclick = () => void this.about(); b.append(he, ab); if (document.fullscreenEnabled) { const f = el('button', 'ghost', 'Teljes képernyő'); f.onclick = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); b.append(f); } opts.append(b);
    draw(); m.append(strip, opts); this.root.append(m); go.focus({ preventScroll: true });
  }
  closeMenu(): void { this.menu?.remove(); this.menu = null; }
  private open(title: string): HTMLElement { this.sheet?.remove(); const s = (this.sheet = el('section', 'sheet')), x = el('button', 'x', 'Bezárás'); x.onclick = () => this.closeSheet(); s.append(x, el('h2', '', title)); this.root.append(s); return s; }
  closeSheet(): boolean { const had = !!this.sheet; this.sheet?.remove(); this.sheet = null; return had; }
  help(): void {
    if (this.sheet) { this.closeSheet(); return; }
    const s = this.open('Kezelés'), t = el('table'); s.append(el('p', '', 'Minden kezelőszerv egérrel is mozgatható a fülkében. Körbenézés: húzás a bal gombbal, nagyítás: görgő.'));
    const list = (h: string, rows: { key: string; what: string }[]) => { const t = el('table'); for (const k of rows) { const r = el('tr'), a = el('td'); a.append(el('kbd', '', k.key)); r.append(a, el('td', '', k.what)); t.append(r); } s.append(el('h3', '', h), t); };
    s.append(el('h3', '', 'Így indulsz el (egyszerű vezetés)'), el('p', '', 'Zárd az ajtókat (E), majd told előre a kart (W, akár háromszor). A vonat a sebességkorlát fölé magától nem gyorsít.'), el('h3', '', 'Így állsz meg'), el('p', '', 'Nagyjából 400 m-rel a megálló előtt vedd vissza a kart (S), majd fékezz, amikor a bal oldali teendő kéri. Ha megálltál, nyisd az ajtókat (E), és várd meg az utascserét. Ha túlfutottál, az R-rel visszatolathatsz.'));
    list('Egyszerű vezetés', EASY_KEYS); list('Játékvezérlő', PAD_HELP); s.append(el('h3', '', 'Elindulás a valódi fülkében'), el('p', '', 'Zárd az ajtókat (K), oldd a rögzítőféket (P) és a légféket (T, „Menet” állásig), tedd a villát sorosra (D), és tartsd nyomva a menetgombot (W). Fékezés: engedd el a menetgombot (S), majd villamos fék (F); megálláshoz és tartáshoz a Knorr-légfék (G).')); list('Valódi fülke és általános billentyűk', KEYS);
  }
  /** A menet végi értékelés. */
  results(v: Service, stations: StationData[], again: () => void): void {
    const s = this.open('Menetlevél'); s.append(el('p', 'bigscore', `${Math.round(v.score)} pont`), el('p', '', `Minősítés: ${v.grade()}`)); const n = Math.max(1, v.stops.length), avg = v.stops.reduce((a, q) => a + q.miss, 0) / n, pax = v.stops.reduce((a, q) => a + q.on, 0);
    s.append(el('p', '', `Átlagos megállási eltérés ${avg.toFixed(1).replace('.', ',')} m, felszálló utas ${pax}, korlát fölött ${Math.round(v.overSeconds)} másodperc, rántás ${v.jerks}.`)); const t = el('table'), h = el('tr'); for (const x of ['Megálló', 'Eltérés', 'Menetrend', 'Utas', 'Pont']) h.append(el('th', '', x)); t.append(h);
    for (const q of v.stops) { const r = el('tr'), d = Math.round(q.delay / 60); for (const x of [stations[q.station].name, `${q.miss.toFixed(1).replace('.', ',')} m`, d === 0 ? 'pontos' : d > 0 ? `+${d} perc` : `${d} perc`, `+${q.on} / −${q.off}`, String(q.points)]) r.append(el('td', '', x)); t.append(r); } s.append(t);
    const b = el('button', 'go', 'Új menet'); b.type = 'button'; b.onclick = () => { this.closeSheet(); again(); }; s.append(b);
  }
  async about(): Promise<void> {
    const s = this.open('Névjegy'); s.append(el('p', '', `Verzió: ${__APP_VERSION__}`), el('p', '', 'Magáncélú szimulátor a budapesti H8-as HÉV vonaláról. Nem a BKK, a BKV vagy a MÁV-HÉV terméke.'));
    const p = (h: string, html: string) => { s.append(el('h3', '', h)); const q = el('p'); q.innerHTML = html; s.append(q); };
    p('Térkép', '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap közreműködők</a>, ODbL 1.0');
    p('Domborzat', 'Copernicus DEM GLO-30. © DLR e.V. 2010–2014 és © Airbus Defence and Space GmbH 2014–2018, az Európai Unió és az ESA Copernicus programjában; minden jog fenntartva.');
    p('Menetrend', 'BKK Budapesti Közlekedési Központ, GTFS-menetrend.'); p('Szoftver', 'three.js (MIT)');
    s.append(el('h3', '', 'Fotók'), el('p', '', 'A modellek a Wikimedia Commons alábbi képei alapján készültek. A „textúra” jelölésű képek részletei a játékban is megjelennek.'));
    try { const c = (await (await fetch(new URL('data/credits.json', document.baseURI))).json()) as Credit[], t = el('table'); for (const x of c) { const r = el('tr'), a = el('td'), k = el('a', '', x.title); k.href = x.page; k.target = '_blank'; k.rel = 'noopener'; a.append(k); r.append(a, el('td', '', `${x.author}, ${x.license}${x.use === 'texture' ? ', textúra' : ''}`)); t.append(r); } s.append(t); } catch { s.append(el('p', '', 'A fotólista nem tölthető be.')); }
  }
  tip(text: string | null, x = 0, y = 0): void { this.tipEl.hidden = !text; if (text) { if (this.tipEl.textContent !== text) this.tipEl.textContent = text; this.tipEl.style.left = `${x}px`; this.tipEl.style.top = `${y}px`; } }
  toast(text: string, level: 'info' | 'warn' | 'error' = 'info'): void { this.toastEl?.remove(); this.toastEl = el('div', `toast ${level}`, text); this.toastEl.setAttribute('role', 'status'); this.root.append(this.toastEl); clearTimeout(this.toastT); this.toastT = window.setTimeout(() => { this.toastEl?.remove(); this.toastEl = null; }, 5000); }
}
