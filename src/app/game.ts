// Összerakás: adatok, megjelenítés, szimuláció, járművek, fülke, kamera, bevitel, felület. Gazdája a koordinátor.
import { Euler, Matrix4, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { flag, param, paramNum } from '../core/query.ts';
import { clamp } from '../core/coords.ts';
import type { TrackId } from '../core/types.ts';
import { loadMainData, type MainData } from '../world/loadData.ts';
import '../render/library.ts';
import { DynamicSet } from '../render/dynamic.ts';
import { WorldView } from '../render/view.ts';
import { PerfPanel } from '../render/perfPanel.ts';
import { headlightFrom } from '../render/lights.ts';
import { TrainView, loadTrainAssets, rideGain } from '../vehicle/train.ts';
import { CabView, loadCabAssets } from '../cab/cab.ts';
import { createSimulation } from '../sim/simulation.ts';
import { CONTROLS, type ControlId, type SimEvent, type Simulation, type StartOptions } from '../sim/contract.ts';
import { CAB } from '../vehicle/dims.ts';
import { DEFAULT_PREFS, type Prefs, Ui } from './ui.ts';
import { type Action, EASY_KEYS, KEYS } from './keys.ts';
import { type Advice, Coach } from './coach.ts';
import { EASY_OWNED, EasyDriver, type EasyWorld } from './easy.ts';
import { Hud } from './hud.ts';
import { Service } from './service.ts';
import { Announcer, Sound } from './sound.ts';
import { Pad, type PadAction } from './pad.ts';
import { clearRun, loadRun, type SavedRun, saveRun } from './progress.ts';
import { hm } from './hud.ts';
import { aspectOf, nextSignal } from '../sim/signals.ts';
import { signalSpots } from '../render/dyn/signals.ts';
import { WEATHER, type WeatherKind } from '../render/weather.ts';

export type CamMode = 'cab' | 'saloon' | 'outside' | 'free';
export interface FreeCam { x: number; y: number; h: number; tx: number; ty: number; th: number; fov?: number }
/** A fülke választható kényelmi műveletei (a fülkemodell adja, ha van). */
interface CabExtras { click?(id: ControlId, button: number): void; drag?(id: ControlId, dx: number, dy: number): void; release?(id: ControlId): void; highlight?(id: ControlId | null): void; eye?: { x: number; y: number; z: number } }
const STORE = 'hev-h8-beallitasok';
function loadPrefs(): Prefs { try { return { ...DEFAULT_PREFS, ...(JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<Prefs>) }; } catch { return { ...DEFAULT_PREFS }; } }
const FOV = { cab: 62, saloon: 62, outside: 50, free: 55 };

export class Game {
  view!: WorldView; data!: MainData; sim!: Simulation; train!: TrainView; cab!: CabView; mode: CamMode = 'cab'; frozen = false; paused = false;
  /** körbenézés: yaw + jobbra, pitch + lefelé (rad) */
  yaw = 0; pitch = 0; zoom = 1; dist = 28; free: FreeCam | null = null; frameTimes: number[] = []; readonly ui: Ui;
  prefs: Prefs = loadPrefs(); readonly easy = new EasyDriver(); readonly coach = new Coach(); readonly service = new Service(); readonly sound = new Sound(); readonly voice = new Announcer(); readonly hud: Hud; hudOn = true; private advice: Advice | null = null; private announced = -1; private world!: EasyWorld;
  /** hangok és egyéb figyelők */
  readonly listeners: ((e: SimEvent) => void)[] = [];
  private canvas: HTMLCanvasElement; private others = new Map<string, TrainView>(); private dyn!: DynamicSet; private perf!: PerfPanel; private timetable: unknown; private held = new Set<string>(); private hover: ControlId | null = null; private grab: { id: ControlId; moved: number } | null = null; private opts!: StartOptions; private ptr = { x: 0, y: 0, dirty: false };
  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) { this.canvas = canvas; this.ui = new Ui(ui);
    this.hud = new Hud({ handle: (d) => { this.easyDo(d > 0 ? 'up' : 'down'); this.canvas.focus(); }, doors: () => { this.easyDo('doors'); this.canvas.focus(); }, horn: (on) => this.sim.controls.set('kurt', on ? 1 : 0), mode: () => this.act('drive'), map: () => { this.act('map'); this.canvas.focus(); } }); ui.prepend(this.hud.root);
  }
  /** az egyszerű vezetés él-e (az automata mellett nem) */
  get easyOn(): boolean { return this.prefs.drive !== 'real' && !this.sim.auto; }
  private easyDo(a: (typeof EASY_KEYS)[number]['do']): void {
    if (!this.easyOn || this.paused) return; const e = this.easy;
    if (a === 'up' || a === 'down') { if (e.reversing) e.reversing = false; else e.step(a === 'up' ? 1 : -1); } else if (a === 'neutral') { e.reversing = false; e.handle = 0; }
    else if (a === 'doors') { const m = e.toggleDoors(this.sim, this.world); if (m) this.ui.toast(m, 'warn'); } else if (e.reversing) e.reversing = false; else if (this.sim.indicators.speedKmh < 1) { e.handle = 0; e.doorsWanted = false; e.reversing = true; } else this.ui.toast('Tolatni csak álló helyzetből lehet.', 'warn');
  }
  private savePrefs(): void { try { localStorage.setItem(STORE, JSON.stringify(this.prefs)); } catch { /* privát mód */ } }
  setWeather(k: WeatherKind): void { this.prefs.weather = k; this.view.setWeather(k); }
  private onEvent(e: SimEvent): void {
    if (e.type === 'message') this.ui.toast(e.text, e.level); this.sound.event(e); const m = this.service.event(e, this.sim); if (m) this.ui.toast(m);
    if (e.type === 'depart') this.announce(this.sim.nextStation, true); if (e.type === 'arrive') this.checkpoint(e.station);
    if (e.type === 'finish') { clearRun(); this.coach.finish(); this.sound.chime(); if (this.prefs.voice) this.voice.say('Végállomás. Kérjük, minden utasunk szálljon le. Köszönjük, hogy velünk utazott.'); if (this.interactive) window.setTimeout(() => { if (this.service.finished) this.ui.results(this.service, this.data.stations, () => this.openMenu(false)); }, 6000); }
  }
  /** a következő fényjelző a kijelzőnek; vörös túlhaladása pontlevonás */
  signal: { text: string; aspect: 'red' | 'yellow' | 'green' } | null = null; private lastSig: { s: number; red: boolean } | null = null;
  private watchSignals(): void {
    const me = this.sim.player, n = nextSignal(signalSpots, me, this.data.net); if (this.lastSig && me.s > this.lastSig.s + 3) { if (this.lastSig.red && !this.sim.auto && me.speed > 0.5) { this.ui.toast('Megállj jelzőt haladtál meg!', 'error'); this.service.score -= 50; } this.lastSig = null; }
    if (!n || n.dist > 900) { this.signal = null; return; } const a = aspectOf(n.spot, signalSpots, this.sim.traffic); if (n.dist > 4) this.lastSig = { s: n.spot.s, red: a === 'red' };
    this.signal = { aspect: a, text: `${a === 'red' ? 'Megállj' : a === 'yellow' ? 'Lassan' : 'Szabad'}, ${Math.round(Math.max(0, n.dist))} m` };
  }
  private announce(i: number, next: boolean): void { const n = this.data.stations[i].name, end = i === (this.opts.dir === 'out' ? this.data.stations.length - 1 : 0); this.sound.chime(); if (this.prefs.voice && !this.sound.muted) this.voice.say(next ? `A következő megálló: ${n}.${end ? ' Végállomás.' : ''}` : `${n} következik.${end ? ' Végállomás.' : ''}`); }
  private interactive = false; private readonly pad = new Pad();
  /** Mentés minden kiszolgált megállónál. A böngésző bezárása után innen folytatható a menet. */
  private checkpoint(station: number): void { if (!this.interactive || station === (this.opts.dir === 'out' ? this.data.stations.length - 1 : 0)) return; saveRun({ v: 1, at: Date.now(), o: { ...this.opts, station, timeOfDay: this.sim.time, auto: this.sim.auto }, service: this.service.state(), drive: this.prefs.drive, weather: this.view.weather }); }
  private resumeRun(r: SavedRun): void { this.prefs = { ...this.prefs, drive: r.drive, weather: r.weather }; this.sound.unlock(); this.sound.volume = this.prefs.volume; this.setWeather(r.weather); this.run(r.o); this.service.restore(r.service); this.mode = 'cab'; this.canvas.focus(); }
  /** szünet be- és kikapcsolása látható jelzéssel */
  setPaused(on: boolean, why = ''): void { if (!on) { this.ui.pause(null); this.paused = false; this.sound.unlock(); this.canvas.focus(); return; } this.paused = true; this.held.clear(); this.voice.stop(); this.sound.suspend(); this.ui.pause(() => this.setPaused(false), why); }
  private onPad(a: PadAction): void {
    if (this.ui.pausedShown) { if (a === 'menu' || a === 'doors') this.setPaused(false); return; } if (this.ui.menuOpen) return;
    if (a === 'camera') this.act('camNext'); else if (a === 'menu') this.act('menu'); else if (a === 'map') this.act('map'); else if (this.easyOn) this.easyDo(a); else this.ui.toast('A játékvezérlő az egyszerű vezetéshez való. Átváltás: 5.');
  }

  async start(): Promise<void> {
    const auto = flag('auto') || ['station', 'dir', 'view', 'layers', 'time', 'play'].some((k) => param(k) !== '') || navigator.webdriver;
    this.ui.loading('Pálya és jármű betöltése…', 0.05);
    this.data = await loadMainData(); this.ui.loading('Pálya és jármű betöltése…', 0.2); await Promise.all([loadTrainAssets(), loadCabAssets()]); this.ui.loading('Menetrend betöltése…', 0.35);
    this.timetable = await fetch(this.data.base + 'timetable.json').then((r) => r.json());
    this.view = new WorldView(this.canvas, this.data.net, this.data.base, { quality: this.prefs.quality === 'auto' ? 'high' : this.prefs.quality, pixelRatio: paramNum('dpr', Math.min(devicePixelRatio, 1.5)), chunkRadius: paramNum('radius', 3000), layers: param('layers') ? param('layers').split(',') : undefined });
    const adaptive = this.prefs.quality === 'auto' && !param('dpr') && !navigator.webdriver; this.view.adaptive = false; /* a töltés lassú képkockái ne vegyék le a felbontást */ this.ui.onQuality = (p) => { this.prefs = p; this.savePrefs(); location.reload(); };
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.paused = true; this.view.renderer.setAnimationLoop(null); this.sound.suspend(); this.ui.fatal('Megszakadt a grafikus kapcsolat', 'A videokártya leállította a megjelenítést, például alvás vagy illesztőprogram-váltás miatt. Az utolsó megállóig megtett menet el van mentve, a menüből folytathatod.'); });
    this.dyn = new DynamicSet(this.view.root, this.data);
    this.perf = new PerfPanel(this.view); this.onPerf = () => this.perf.toggle();
    const dir = param('dir', 'out') as TrackId;
    this.run({ dir, station: paramNum('station', dir === 'in' ? 19 : 0), units: paramNum('units', 1) as 1 | 2, livery: param('livery', 'turquoise') as 'dark' | 'turquoise', timeOfDay: paramNum('time', 14) * 3600, day: param('day', 'weekday') as StartOptions['day'], auto: flag('auto') });
    if (param('weather') in WEATHER) this.prefs.weather = param('weather') as WeatherKind; this.view.setWeather(auto && !param('weather') ? 'clear' : this.prefs.weather); this.mode = param('view', 'cab') as CamMode; await this.view.init(); this.placeCamera(); this.ui.loading('Környezet betöltése…', 0.45);
    // játékosnál az összes látható szakaszt megvárjuk (legfeljebb 25 s), hogy a feltöltésük ne menet közben akasszon; az eszközöknek elég a közeli környék
    const until = performance.now() + (auto ? 60000 : 25000); for (let top = 0.45; performance.now() < until && !(auto ? this.view.ready(700) : this.view.settled); ) { this.tick(0); const st = this.view.stats(); top = Math.max(top, 0.45 + 0.53 * Math.min(1, st.chunksLoaded / Math.max(12, st.chunksLoaded + st.chunksPending))); this.ui.loading('Környezet betöltése…', top); await new Promise((ok) => setTimeout(ok, 40)); }
    if (!auto) await this.warmGpu(); this.view.adaptive = adaptive; this.ui.loading(null); this.interactive = !navigator.webdriver; this.bind();
    (window as unknown as { __hev: unknown }).__hev = this.api();
    if (!auto) { this.mode = 'outside'; this.yaw = 2.4; this.paused = true; this.openMenu(false); }
    let last = performance.now();
    this.view.renderer.setAnimationLoop(() => { const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); this.frameTimes.push(n - last); last = n; if (this.frameTimes.length > 36000) this.frameTimes.shift(); this.tick(this.frozen || this.paused ? 0 : dt); });
  }
  /** A videokártya az első kirajzoláskor készíti elő az anyagokat, ez másodpercekig akadozik. Történjen a töltőképernyő mögött, minden nézetben, amíg a képkockák ki nem simulnak. */
  private async warmGpu(): Promise<void> {
    const views: CamMode[] = ['outside', 'cab', 'saloon', 'cab'], frame = () => new Promise<void>((ok) => { const t = window.setTimeout(ok, 250); requestAnimationFrame(() => { clearTimeout(t); ok(); }); }); // háttérben lévő ablaknál sem ragad be
    for (const [i, m] of views.entries()) { this.mode = m; this.yaw = m === 'outside' ? 2.4 : 0; const end = performance.now() + 5000; for (let calm = 0, last = performance.now(); calm < 12 && last < end; ) { this.tick(0); await frame(); const n = performance.now(); calm = n - last < 40 ? calm + 1 : 0; last = n; this.ui.loading('Grafika előkészítése…', 0.98 + 0.005 * i); } }
  }
  /** Új menet: szimuláció és saját vonat a megadott beállításokkal. */
  run(o: StartOptions): void {
    this.opts = o; this.ui.pause(null); rideGain.value = this.prefs.motion ? 1 : 0; this.voice.stop();
    // a régi vonatok a képről rögtön eltűnnek, de az anyagaik csak később szabadulnak fel: különben az utolsó használójukkal a lefordult árnyalók is törlődnének, és az új menet egy másodperces akadással indulna
    { const old = [this.train, ...this.others.values()].filter((v) => !!v); for (const v of old) v.root.removeFromParent(); this.others.clear(); if (old.length) window.setTimeout(() => { for (const v of old) v.dispose(); }, 3000); }
    this.sim = createSimulation({ net: this.data.net, stations: this.data.stations, timetable: this.timetable }, o);
    this.train = new TrainView(this.data.net, this.sim.player); this.view.root.add(this.train.root);
    this.cab = new CabView(this.sim.controls); this.train.leadCar.add(this.cab.root); this.view.setTime(this.sim.time); this.yaw = this.pitch = 0; this.zoom = 1; this.paused = false;
    this.world = { net: this.data.net, stations: this.data.stations, dir: o.dir }; this.easy.reset(this.sim); this.coach.reset(); this.service.start(o, this.sim, this.data.stations, this.data.net); this.announced = -1; this.advice = null; if (this.easyOn) this.easy.doorsWanted = true;
  }
  private openMenu(running: boolean): void { this.paused = true; this.ui.onClose = () => { this.paused = false; }; this.hud.root.hidden = true; this.ui.showMenu(this.data.stations, this.opts, this.prefs, (o, p) => { this.prefs = p; this.savePrefs(); this.sound.unlock(); this.sound.volume = p.volume; this.setWeather(p.weather); this.run(o); this.mode = 'cab'; this.canvas.focus(); }, running, this.savedCard()); }
  private savedCard(): { text: string; go: () => void } | null { const r = loadRun(); if (!r) return null; const S = this.data.stations; return { text: `${S[r.o.station].name} megállóból ${r.o.dir === 'out' ? 'Gödöllő' : 'Örs vezér tere'} felé, ${hm(r.o.timeOfDay)}, ${Math.round(r.service.score)} pont`, go: () => this.resumeRun(r) }; }

  tick(dt: number): void {
    if (this.interactive) this.pad.poll((a) => this.onPad(a), (v) => { if (!this.ui.menuOpen) this.sim.controls.set('kurt', v ? 1 : 0); }, (x, y) => this.look(x, y));
    const easy = this.easyOn ? this.easy : null; this.advice = this.coach.advise(this.sim, this.world, easy, dt);
    for (let t = dt; t > 1e-6; t -= 1 / 60) { easy?.drive(this.sim, this.world); this.sim.step(Math.min(t, 1 / 60)); }
    for (const e of this.sim.drainEvents()) { this.onEvent(e); for (const f of this.listeners) f(e); }
    this.service.tick(this.sim, dt); if (dt > 0) this.watchSignals(); { const d = this.sim.distanceToStop, n = this.sim.nextStation; if (dt > 0 && d < 260 && d > 60 && this.sim.indicators.speedKmh > 8 && this.announced !== n) { this.announced = n; this.announce(n, false); } }
    this.train.update(this.sim.player, dt); this.cab.update(this.sim.indicators, dt); this.view.setTime(this.sim.time);
    const seen = new Set<string>();
    for (const p of this.sim.traffic) { seen.add(p.id); let v = this.others.get(p.id); if (!v) { v = new TrainView(this.data.net, p); this.others.set(p.id, v); this.view.root.add(v.root); } v.update(p, dt); }
    for (const [id, v] of this.others) if (!seen.has(id)) { v.dispose(); this.others.delete(id); }
    this.moveFree(1 / 60); this.placeCamera(); this.pointAt(); this.dyn.update(this.view.eye, dt, this.sim);
    const hl = this.view.lamps.headlight; hl.on = [0, 0.4, 1][this.sim.player.headlight]; headlightFrom(this.train.leadCar, hl);
    this.view.rainNear = this.mode === 'cab' ? 2.6 : this.mode === 'saloon' ? 30 : 0.4; this.view.render(); this.perf.update();
    let near = 1e9; const eye = this.view.eye; for (const c of this.data.net.crossings) { if (c.kind !== 'road') continue; const q = Math.hypot(c.x - eye.x, -c.y - eye.z); if (q < near && q < 130 && this.sim.crossing(c.node).warning) near = q; }
    this.sound.tick(this.sim, dt, { outside: this.mode === 'outside' || this.mode === 'free', near, rain: WEATHER[this.view.weather].rain, run: !this.paused && !this.frozen });
    this.hud.root.hidden = !this.hudOn || this.ui.menuOpen; this.hud.root.classList.toggle('nocoach', !this.prefs.coach || this.sim.auto);
    if (!this.hud.root.hidden) this.hud.update({ sim: this.sim, stations: this.data.stations, net: this.data.net, dir: this.opts.dir, advice: this.advice, easy, service: this.service, signal: this.signal }, performance.now());
  }

  // --- kamera ---
  private m = new Matrix4(); private q = new Quaternion(); private e = new Vector3(); private t = new Vector3(); private eu = new Euler(0, 0, 0, 'YXZ'); private static UP = new Vector3(0, 1, 0);
  private placeCamera(): void {
    const cam = this.view.camera, M = this.train.leadCar.matrix; let fov = FOV[this.mode] / this.zoom;
    this.cab.setVisible(this.mode === 'cab'); this.train.setCabView(this.mode === 'cab');
    if (this.mode === 'free' && this.free) {
      const f = this.free; this.view.eye.set(f.x, f.h, -f.y); this.m.lookAt(this.view.eye, this.e.set(f.tx, f.th, -f.ty), Game.UP); cam.quaternion.setFromRotationMatrix(this.m); fov = (f.fov ?? FOV.free) / this.zoom;
    } else if (this.mode === 'outside') {
      const M = this.train.leadRail, a = this.yaw + 0.5, p = clamp(this.pitch + 0.16, -0.05, 1.4), r = this.dist; this.e.set(Math.sin(a) * r * Math.cos(p), 1.6 + Math.sin(p) * r, -Math.cos(a) * r * Math.cos(p) - 4).applyMatrix4(M);
      const g = this.data.ground.heightAt(this.e.x, -this.e.z) + 0.6; if (this.e.y < g) this.e.y = g;
      this.view.eye.copy(this.e); this.m.lookAt(this.e, this.t.set(0, 1.9, 0).applyMatrix4(M), Game.UP); cam.quaternion.setFromRotationMatrix(this.m);
    } else {
      const eye = this.mode === 'cab' ? ((this.cab as CabExtras).eye ?? { x: CAB.eyeX, y: CAB.eyeY, z: CAB.eyeZ }) : { x: 0.25, y: 2.3, z: 3 };
      const R = this.train.ride, g = rideGain.value; // a fej a kocsihoz képest is mozog: fékezéskor előre, ívben kifelé
      this.view.eye.copy(this.e.set(eye.x + R.nod.x * 0.6 * g, eye.y - Math.abs(R.head.x) * 0.12 * g, eye.z - R.head.x * g).applyMatrix4(M)); cam.quaternion.setFromRotationMatrix(this.m.extractRotation(M)).multiply(this.q.setFromEuler(this.eu.set(-this.pitch, -this.yaw, 0)));
    }
    if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  private moveFree(dt: number): void {
    const f = this.free; if (this.mode !== 'free' || !f || !this.held.size) return;
    const h = (a: string) => (this.held.has(a) ? 1 : 0), v = (h('ShiftLeft') || h('ShiftRight') ? 80 : 12) * dt, dx = f.tx - f.x, dy = f.ty - f.y, L = Math.hypot(dx, dy) || 1, fw = (h('ArrowUp') - h('ArrowDown')) * v, sd = (h('ArrowRight') - h('ArrowLeft')) * v, up = (h('PageUp') - h('PageDown')) * v;
    const mx = (dx * fw + dy * sd) / L, my = (dy * fw - dx * sd) / L; f.x += mx; f.tx += mx; f.y += my; f.ty += my; f.h += up; f.th += up;
  }
  private look(dx: number, dy: number): void {
    const k = 0.003 / this.zoom;
    if (this.mode === 'free' && this.free) { const f = this.free, a = Math.atan2(f.ty - f.y, f.tx - f.x) + dx * k, L = Math.hypot(f.tx - f.x, f.ty - f.y), p = clamp(Math.atan2(f.th - f.h, L) + dy * k, -1.5, 1.5); f.tx = f.x + Math.cos(a) * 100 * Math.cos(p); f.ty = f.y + Math.sin(a) * 100 * Math.cos(p); f.th = f.h + Math.sin(p) * 100; return; }
    const s = this.mode === 'outside' ? 1 : -1; this.yaw += dx * k * s; this.pitch = clamp(this.pitch + dy * k * s, -1.35, 1.35);
  }
  setMode(m: CamMode): void {
    if (m === 'free') { const e = this.view.eye, d = new Vector3(0, 0, -50).applyQuaternion(this.view.camera.quaternion); this.free = { x: e.x, y: -e.z, h: e.y, tx: e.x + d.x, ty: -(e.z + d.z), th: e.y + d.y }; }
    this.mode = m; this.zoom = 1; this.pitch = 0; this.yaw = 0; this.ui.tip(null);
  }

  // --- bevitel ---
  private ray = new Raycaster(); private ndc = new Vector2();
  private pointAt(): void {
    if (this.mode !== 'cab' || !this.ptr.dirty || this.grab) return; this.ptr.dirty = false;
    this.ray.setFromCamera(this.ndc.set((this.ptr.x / innerWidth) * 2 - 1, 1 - (this.ptr.y / innerHeight) * 2), this.view.camera);
    this.view.camera.updateMatrixWorld(); const h = this.cab.pick(this.ray.ray), id = h?.id ?? null;
    if (id !== this.hover) { this.hover = id; (this.cab as CabExtras).highlight?.(id); this.canvas.style.cursor = id ? 'pointer' : ''; }
    if (h) { const d = CONTROLS.find((c) => c.id === h.id); this.ui.tip(`${h.label}: ${d?.positions[this.sim.controls.get(h.id)] ?? ''}`, this.ptr.x, this.ptr.y); } else this.ui.tip(null);
  }
  private use(id: ControlId, button: number): void {
    if (this.easyOn && EASY_OWNED.has(id)) { this.ui.toast('Egyszerű módban ezt a kar kezeli. A valódi fülkéhez nyomd meg az 5-öt.'); return; }
    const c = this.cab as CabExtras; if (c.click) { c.click(id, button); return; }
    const d = CONTROLS.find((q) => q.id === id)!, v = this.sim.controls.get(id); this.sim.controls.set(id, d.positions.length === 2 ? 1 - v : v + (button === 2 ? -1 : 1));
  }
  private bind(): void {
    const c = this.canvas; c.tabIndex = 0; window.addEventListener('resize', () => this.view.resize()); window.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => { this.sound.unlock(); c.focus(); c.setPointerCapture(e.pointerId); if (this.hover && this.mode === 'cab') { this.grab = { id: this.hover, moved: 0 }; if (CONTROLS.find((q) => q.id === this.hover)?.spring !== undefined) this.use(this.hover, e.button); } });
    c.addEventListener('pointermove', (e) => { this.ptr = { x: e.clientX, y: e.clientY, dirty: true }; if (!e.buttons) return; if (this.grab) { this.grab.moved += Math.abs(e.movementX) + Math.abs(e.movementY); if (this.grab.moved > 4 && !(this.easyOn && EASY_OWNED.has(this.grab.id))) (this.cab as CabExtras).drag?.(this.grab.id, e.movementX, e.movementY); } else this.look(e.movementX, e.movementY); });
    const up = (e: PointerEvent) => { const g = this.grab; this.grab = null; if (!g) return; const d = CONTROLS.find((q) => q.id === g.id)!; if (d.spring !== undefined) this.sim.controls.set(g.id, d.spring); else if (g.moved <= 4) this.use(g.id, e.button); (this.cab as CabExtras).release?.(g.id); this.ptr.dirty = true; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); if (this.hover && this.mode === 'cab' && !(this.easyOn && EASY_OWNED.has(this.hover))) { this.sim.controls.step(this.hover, e.deltaY > 0 ? -1 : 1); this.ptr.dirty = true; } else if (this.mode === 'outside') this.dist = clamp(this.dist * Math.exp(e.deltaY * 0.001), 6, 220); else this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.001), 0.7, 5); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; const k = KEYS.find((q) => q.code === e.code);
      if (this.ui.menuOpen) { if (e.code === 'Escape' && !this.ui.closeSheet() && this.opts) { this.ui.closeMenu(); this.paused = false; } return; }
      if (this.ui.pausedShown) { if (e.code === 'Escape' || e.code === 'Pause') { e.preventDefault(); this.setPaused(false); } return; }
      this.sound.unlock(); if (e.target instanceof HTMLElement && e.target.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return;
      if (this.easyOn && !(this.mode === 'free' && e.code.startsWith('Arrow'))) { const q = EASY_KEYS.find((z) => z.codes.includes(e.code)); if (q) { e.preventDefault(); if (!e.repeat) this.easyDo(q.do); return; } }
      if (e.code.startsWith('Arrow') || e.code.startsWith('Page') || e.code.startsWith('Shift')) { this.held.add(e.code); if (!e.code.startsWith('Shift')) e.preventDefault(); return; }
      if (!k) return; e.preventDefault(); if (e.repeat) return; if (k.action) { this.act(k.action); return; }
      const q = k.control!, s = this.sim.controls; if (this.easyOn && EASY_OWNED.has(q.id)) { this.ui.toast('Ez a gomb a valódi fülkéhez tartozik. Átváltás: 5.'); return; } this.held.add(e.code); if (q.id === 'hangos') this.announce(this.sim.nextStation, true);
      if (q.step) s.step(q.id, q.step); else if (q.set !== undefined) s.set(q.id, q.set); else if (q.hold !== undefined) s.set(q.id, q.hold); else { const n = CONTROLS.find((d) => d.id === q.id)!.positions.length; s.set(q.id, (s.get(q.id) + 1) % n); }
    });
    window.addEventListener('keyup', (e) => { this.held.delete(e.code); const q = KEYS.find((z) => z.code === e.code)?.control; if (q?.up !== undefined && !this.ui.menuOpen && !(this.easyOn && EASY_OWNED.has(q.id))) this.sim.controls.set(q.id, q.up); });
    window.addEventListener('blur', () => this.held.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.interactive && !this.paused && !this.frozen && !this.ui.menuOpen) this.setPaused(true, 'A játék megállt, amíg az ablak nem látszott.'); });
    window.addEventListener('gamepadconnected', () => this.ui.toast('Játékvezérlő csatlakoztatva. A kiosztás a súgóban van (H).'));
  }
  /** a hangrendszer köti be */ onMute: () => void = () => {}; /** a mérőpanel köti be */ onPerf: () => void = () => {};
  private act(a: Action): void {
    const order: CamMode[] = ['cab', 'saloon', 'outside', 'free'];
    if (a === 'cam1' || a === 'cam2' || a === 'cam3' || a === 'cam4') this.setMode(order[+a[3] - 1]);
    else if (a === 'camNext') this.setMode(order[(order.indexOf(this.mode) + 1) % 4]);
    else if (a === 'auto') { this.sim.auto = !this.sim.auto; this.easy.reset(this.sim); if (!this.sim.auto && this.prefs.drive === 'auto') this.prefs.drive = 'easy'; this.ui.toast(this.sim.auto ? 'Az automata vezető átvette a vonatot.' : 'Te vezetsz.'); }
    else if (a === 'emergency') { if (this.easyOn) { this.easy.handle = -4; this.easy.reversing = false; } else this.sim.controls.set('knorr', 12); }
    else if (a === 'help') this.ui.help(); else if (a === 'hud') this.hudOn = !this.hudOn; else if (a === 'mute') { const m = this.sound.toggle(); if (m) this.voice.stop(); this.ui.toast(m ? 'Hang kikapcsolva' : 'Hang bekapcsolva'); this.onMute(); }
    else if (a === 'map') this.hud.setBig(!this.hud.big);
    else if (a === 'weather') { const ks = Object.keys(WEATHER) as WeatherKind[], k = ks[(ks.indexOf(this.view.weather) + 1) % ks.length]; this.setWeather(k); this.savePrefs(); this.ui.toast(`Időjárás: ${WEATHER[k].name}`); }
    else if (a === 'drive') { const real = this.prefs.drive !== 'real' && !this.sim.auto; this.sim.auto = false; this.prefs.drive = real ? 'real' : 'easy'; this.savePrefs(); this.easy.reset(this.sim); this.ui.toast(real ? 'Valódi fülke: villa, menetgomb, Knorr külön. Súgó: H' : 'Egyszerű vezetés: W gáz, S fék, E ajtó'); } else if (a === 'perf') this.onPerf();
    else if (a === 'pause') this.setPaused(!this.paused);
    else if (a === 'menu') { if (this.hud.big) this.hud.setBig(false); else if (!this.ui.closeSheet()) this.openMenu(true); }
  }

  /** Teszt- és mérőfelület: window.__hev (tools/shot.ts, tools/bench.ts használja). */
  private api() {
    const g = this;
    return {
      game: g,
      get settled() { return g.view.settled; }, get errors() { return g.view.errors; },
      stats: () => g.view.stats(),
      freeze: (v: boolean) => { g.frozen = v; },
      setMode: (m: CamMode, yaw = 0, pitch = 0) => { g.mode = m; g.yaw = yaw; g.pitch = pitch; },
      setFree: (f: FreeCam) => { g.mode = 'free'; g.free = f; },
      /** kamera a pályához kötve: km, oldaltávolság (+ jobbra), magasság a sínkorona felett; nézési pont ugyanígy */
      setTrackCam: (c: { km: number; d: number; up: number; tkm: number; td: number; tup: number; fov?: number }) => {
        const p = g.data.net.out.at(c.km), t = g.data.net.out.at(c.tkm); g.mode = 'free';
        g.free = { x: p.x + Math.sin(p.heading) * c.d, y: p.y - Math.cos(p.heading) * c.d, h: p.h + c.up, tx: t.x + Math.sin(t.heading) * c.td, ty: t.y - Math.cos(t.heading) * c.td, th: t.h + c.tup, fov: c.fov };
      },
      setTime: (hours: number) => { g.sim.time = hours * 3600; },
      setTrain: (s: number) => { g.sim.player.s = s; },
      run: (o: Partial<StartOptions>) => { g.run({ ...g.opts, ...o }); },
      setWeather: (k: WeatherKind) => { g.setWeather(k); }, tick: (dt: number, n = 1) => { for (let i = 0; i < n; i++) g.tick(dt); },
      frames: () => g.frameTimes.splice(0),
    };
  }
}
