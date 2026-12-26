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
import { TrainView, loadTrainAssets } from '../vehicle/train.ts';
import { CabView, loadCabAssets } from '../cab/cab.ts';
import { createSimulation } from '../sim/simulation.ts';
import { CONTROLS, type ControlId, type SimEvent, type Simulation, type StartOptions } from '../sim/contract.ts';
import { CAB } from '../vehicle/dims.ts';
import { Ui } from './ui.ts';
import { type Action, KEYS } from './keys.ts';

export type CamMode = 'cab' | 'saloon' | 'outside' | 'free';
export interface FreeCam { x: number; y: number; h: number; tx: number; ty: number; th: number; fov?: number }
/** A fülke választható kényelmi műveletei (a fülkemodell adja, ha van). */
interface CabExtras { click?(id: ControlId, button: number): void; drag?(id: ControlId, dx: number, dy: number): void; release?(id: ControlId): void; highlight?(id: ControlId | null): void; eye?: { x: number; y: number; z: number } }
const FOV = { cab: 62, saloon: 62, outside: 50, free: 55 };

export class Game {
  view!: WorldView; data!: MainData; sim!: Simulation; train!: TrainView; cab!: CabView; mode: CamMode = 'cab'; frozen = false; paused = false;
  /** körbenézés: yaw + jobbra, pitch + lefelé (rad) */
  yaw = 0; pitch = 0; zoom = 1; dist = 28; free: FreeCam | null = null; frameTimes: number[] = []; readonly ui: Ui;
  /** hangok és egyéb figyelők */
  readonly listeners: ((e: SimEvent) => void)[] = [];
  private canvas: HTMLCanvasElement; private others = new Map<string, TrainView>(); private dyn!: DynamicSet; private perf!: PerfPanel; private timetable: unknown; private held = new Set<string>(); private hover: ControlId | null = null; private grab: { id: ControlId; moved: number } | null = null; private opts!: StartOptions; private ptr = { x: 0, y: 0, dirty: false };
  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) { this.canvas = canvas; this.ui = new Ui(ui); }

  async start(): Promise<void> {
    const auto = flag('auto') || ['station', 'dir', 'view', 'layers', 'time', 'play'].some((k) => param(k) !== '') || navigator.webdriver;
    this.ui.loading('Pálya és jármű betöltése…');
    this.data = await loadMainData(); await Promise.all([loadTrainAssets(), loadCabAssets()]);
    this.timetable = await fetch(this.data.base + 'timetable.json').then((r) => r.json());
    this.view = new WorldView(this.canvas, this.data.net, this.data.base, { pixelRatio: paramNum('dpr', Math.min(devicePixelRatio, 1.5)), chunkRadius: paramNum('radius', 3000), layers: param('layers') ? param('layers').split(',') : undefined });
    this.dyn = new DynamicSet(this.view.root, this.data);
    this.perf = new PerfPanel(this.view); this.onPerf = () => this.perf.toggle();
    const dir = param('dir', 'out') as TrackId;
    this.run({ dir, station: paramNum('station', dir === 'in' ? 19 : 0), units: paramNum('units', 1) as 1 | 2, livery: param('livery', 'turquoise') as 'dark' | 'turquoise', timeOfDay: paramNum('time', 14) * 3600, day: param('day', 'weekday') as StartOptions['day'], auto: flag('auto') });
    this.mode = param('view', 'cab') as CamMode; await this.view.init(); this.placeCamera(); this.ui.loading('Környezet betöltése…');
    for (let i = 0; i < 500 && !this.view.ready(700); i++) { this.tick(0); await new Promise((ok) => setTimeout(ok, 40)); }
    this.ui.loading(null); this.bind();
    (window as unknown as { __hev: unknown }).__hev = this.api();
    if (!auto) { this.mode = 'outside'; this.yaw = 2.4; this.paused = true; this.openMenu(false); }
    let last = performance.now();
    this.view.renderer.setAnimationLoop(() => { const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); this.frameTimes.push(n - last); last = n; if (this.frameTimes.length > 36000) this.frameTimes.shift(); this.tick(this.frozen || this.paused ? 0 : dt); });
  }
  /** Új menet: szimuláció és saját vonat a megadott beállításokkal. */
  run(o: StartOptions): void {
    this.opts = o; this.train?.dispose(); for (const v of this.others.values()) v.dispose(); this.others.clear();
    this.sim = createSimulation({ net: this.data.net, stations: this.data.stations, timetable: this.timetable }, o);
    this.train = new TrainView(this.data.net, this.sim.player); this.view.root.add(this.train.root);
    this.cab = new CabView(this.sim.controls); this.train.leadCar.add(this.cab.root); this.view.setTime(this.sim.time); this.yaw = this.pitch = 0; this.zoom = 1; this.paused = false;
  }
  private openMenu(running: boolean): void { this.paused = true; this.ui.onClose = () => { this.paused = false; }; this.ui.showMenu(this.data.stations, this.opts, (o) => { this.run(o); this.mode = 'cab'; this.canvas.focus(); }, running); }

  tick(dt: number): void {
    for (let t = dt; t > 1e-6; t -= 1 / 60) this.sim.step(Math.min(t, 1 / 60));
    for (const e of this.sim.drainEvents()) { if (e.type === 'message') this.ui.toast(e.text, e.level); for (const f of this.listeners) f(e); }
    this.train.update(this.sim.player, dt); this.cab.update(this.sim.indicators, dt); this.view.setTime(this.sim.time);
    const seen = new Set<string>();
    for (const p of this.sim.traffic) { seen.add(p.id); let v = this.others.get(p.id); if (!v) { v = new TrainView(this.data.net, p); this.others.set(p.id, v); this.view.root.add(v.root); } v.update(p, dt); }
    for (const [id, v] of this.others) if (!seen.has(id)) { v.dispose(); this.others.delete(id); }
    this.moveFree(1 / 60); this.placeCamera(); this.pointAt(); this.dyn.update(this.view.eye, dt, this.sim);
    const hl = this.view.lamps.headlight; hl.on = [0, 0.4, 1][this.sim.player.headlight]; headlightFrom(this.train.leadCar, hl);
    this.view.render(); this.perf.update(); this.ui.update(this.sim, this.data.stations, performance.now());
  }

  // --- kamera ---
  private m = new Matrix4(); private q = new Quaternion(); private e = new Vector3(); private t = new Vector3(); private eu = new Euler(0, 0, 0, 'YXZ'); private static UP = new Vector3(0, 1, 0);
  private placeCamera(): void {
    const cam = this.view.camera, M = this.train.leadCar.matrix; let fov = FOV[this.mode] / this.zoom;
    this.cab.setVisible(this.mode === 'cab'); this.train.setCabView(this.mode === 'cab');
    if (this.mode === 'free' && this.free) {
      const f = this.free; this.view.eye.set(f.x, f.h, -f.y); this.m.lookAt(this.view.eye, this.e.set(f.tx, f.th, -f.ty), Game.UP); cam.quaternion.setFromRotationMatrix(this.m); fov = (f.fov ?? FOV.free) / this.zoom;
    } else if (this.mode === 'outside') {
      const a = this.yaw + 0.5, p = clamp(this.pitch + 0.16, -0.05, 1.4), r = this.dist; this.e.set(Math.sin(a) * r * Math.cos(p), 1.6 + Math.sin(p) * r, -Math.cos(a) * r * Math.cos(p) - 4).applyMatrix4(M);
      const g = this.data.ground.heightAt(this.e.x, -this.e.z) + 0.6; if (this.e.y < g) this.e.y = g;
      this.view.eye.copy(this.e); this.m.lookAt(this.e, this.t.set(0, 1.9, 0).applyMatrix4(M), Game.UP); cam.quaternion.setFromRotationMatrix(this.m);
    } else {
      const eye = this.mode === 'cab' ? ((this.cab as CabExtras).eye ?? { x: CAB.eyeX, y: CAB.eyeY, z: CAB.eyeZ }) : { x: 0.25, y: 2.3, z: 3 };
      this.view.eye.copy(this.e.set(eye.x, eye.y, eye.z).applyMatrix4(M)); cam.quaternion.setFromRotationMatrix(this.m.extractRotation(M)).multiply(this.q.setFromEuler(this.eu.set(-this.pitch, -this.yaw, 0)));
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
    const c = this.cab as CabExtras; if (c.click) { c.click(id, button); return; }
    const d = CONTROLS.find((q) => q.id === id)!, v = this.sim.controls.get(id); this.sim.controls.set(id, d.positions.length === 2 ? 1 - v : v + (button === 2 ? -1 : 1));
  }
  private bind(): void {
    const c = this.canvas; c.tabIndex = 0; window.addEventListener('resize', () => this.view.resize()); window.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); if (this.hover && this.mode === 'cab') { this.grab = { id: this.hover, moved: 0 }; if (CONTROLS.find((q) => q.id === this.hover)?.spring !== undefined) this.use(this.hover, e.button); } });
    c.addEventListener('pointermove', (e) => { this.ptr = { x: e.clientX, y: e.clientY, dirty: true }; if (!e.buttons) return; if (this.grab) { this.grab.moved += Math.abs(e.movementX) + Math.abs(e.movementY); if (this.grab.moved > 4) (this.cab as CabExtras).drag?.(this.grab.id, e.movementX, e.movementY); } else this.look(e.movementX, e.movementY); });
    const up = (e: PointerEvent) => { const g = this.grab; this.grab = null; if (!g) return; const d = CONTROLS.find((q) => q.id === g.id)!; if (d.spring !== undefined) this.sim.controls.set(g.id, d.spring); else if (g.moved <= 4) this.use(g.id, e.button); (this.cab as CabExtras).release?.(g.id); this.ptr.dirty = true; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); if (this.hover && this.mode === 'cab') { this.sim.controls.step(this.hover, e.deltaY > 0 ? -1 : 1); this.ptr.dirty = true; } else if (this.mode === 'outside') this.dist = clamp(this.dist * Math.exp(e.deltaY * 0.001), 6, 220); else this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.001), 0.7, 5); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; const k = KEYS.find((q) => q.code === e.code);
      if (this.ui.menuOpen) { if (e.code === 'Escape' && !this.ui.closeSheet() && this.opts) { this.ui.closeMenu(); this.paused = false; } return; }
      if (e.code.startsWith('Arrow') || e.code.startsWith('Page') || e.code.startsWith('Shift')) { this.held.add(e.code); if (!e.code.startsWith('Shift')) e.preventDefault(); return; }
      if (!k) return; e.preventDefault(); if (e.repeat) return; if (k.action) { this.act(k.action); return; }
      const q = k.control!, s = this.sim.controls; this.held.add(e.code);
      if (q.step) s.step(q.id, q.step); else if (q.set !== undefined) s.set(q.id, q.set); else if (q.hold !== undefined) s.set(q.id, q.hold); else { const n = CONTROLS.find((d) => d.id === q.id)!.positions.length; s.set(q.id, (s.get(q.id) + 1) % n); }
    });
    window.addEventListener('keyup', (e) => { this.held.delete(e.code); const q = KEYS.find((z) => z.code === e.code)?.control; if (q?.up !== undefined && !this.ui.menuOpen) this.sim.controls.set(q.id, q.up); });
    window.addEventListener('blur', () => this.held.clear());
  }
  /** a hangrendszer köti be */ onMute: () => void = () => {}; /** a mérőpanel köti be */ onPerf: () => void = () => {};
  private act(a: Action): void {
    const order: CamMode[] = ['cab', 'saloon', 'outside', 'free'];
    if (a === 'cam1' || a === 'cam2' || a === 'cam3' || a === 'cam4') this.setMode(order[+a[3] - 1]);
    else if (a === 'camNext') this.setMode(order[(order.indexOf(this.mode) + 1) % 4]);
    else if (a === 'auto') { this.sim.auto = !this.sim.auto; this.ui.toast(this.sim.auto ? 'Az automata vezető átvette a vonatot.' : 'Te vezetsz.'); }
    else if (a === 'emergency') this.sim.controls.set('knorr', 12);
    else if (a === 'help') this.ui.help(); else if (a === 'hud') this.ui.hudOn = !this.ui.hudOn; else if (a === 'mute') this.onMute(); else if (a === 'perf') this.onPerf();
    else if (a === 'pause') { this.paused = !this.paused; this.ui.toast(this.paused ? 'Szünet' : 'Folytatás'); }
    else if (a === 'menu') { if (!this.ui.closeSheet()) this.openMenu(true); }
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
      frames: () => g.frameTimes.splice(0),
    };
  }
}
