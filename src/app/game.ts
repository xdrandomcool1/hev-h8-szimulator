// Összerakás: adatok, megjelenítés, szimuláció, járművek, fülke, kamera. ALAPVÁLTOZAT (koordinátor).
import { Matrix4, Quaternion, Vector3 } from 'three';
import { flag, param, paramNum } from '../core/query.ts';
import type { TrackId } from '../core/types.ts';
import { loadMainData, type MainData } from '../world/loadData.ts';
import '../render/library.ts';
import { DynamicSet } from '../render/dynamic.ts';
import { WorldView } from '../render/view.ts';
import { TrainView, loadTrainAssets } from '../vehicle/train.ts';
import { CabView, loadCabAssets } from '../cab/cab.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Simulation } from '../sim/contract.ts';
import { CAB } from '../vehicle/dims.ts';

export type CamMode = 'cab' | 'saloon' | 'outside' | 'free';
export interface FreeCam { x: number; y: number; h: number; tx: number; ty: number; th: number; fov?: number }

export class Game {
  view!: WorldView; data!: MainData; sim!: Simulation; train!: TrainView; cab!: CabView; mode: CamMode = 'cab'; frozen = false;
  yaw = 0; pitch = 0; free: FreeCam | null = null; private canvas: HTMLCanvasElement; private others = new Map<string, TrainView>(); private dyn!: DynamicSet; frameTimes: number[] = [];
  constructor(canvas: HTMLCanvasElement, _ui: HTMLElement) { this.canvas = canvas; }
  async start(): Promise<void> {
    this.data = await loadMainData(); await Promise.all([loadTrainAssets(), loadCabAssets()]);
    const timetable = await fetch(this.data.base + 'timetable.json').then((r) => r.json());
    this.view = new WorldView(this.canvas, this.data.net, this.data.base, { pixelRatio: paramNum('dpr', Math.min(devicePixelRatio, 1.5)), chunkRadius: paramNum('radius', 3000), layers: param('layers') ? param('layers').split(',') : undefined });
    this.sim = createSimulation({ net: this.data.net, stations: this.data.stations, timetable }, { dir: param('dir', 'out') as TrackId, station: paramNum('station', param('dir') === 'in' ? 19 : 0), units: paramNum('units', 1) as 1 | 2, livery: param('livery', 'turquoise') as 'dark' | 'turquoise', timeOfDay: paramNum('time', 14) * 3600, day: 'weekday', auto: flag('auto') });
    this.train = new TrainView(this.data.net, this.sim.player); this.view.root.add(this.train.root);
    this.cab = new CabView(this.sim.controls); this.train.leadCar.add(this.cab.root);
    this.dyn = new DynamicSet(this.view.root, this.data);
    this.mode = param('view', 'cab') as CamMode; this.view.setTime(this.sim.time); await this.view.init();
    addEventListener('resize', () => this.view.resize());
    this.canvas.addEventListener('pointermove', (e) => { if (e.buttons & 1) { this.yaw += e.movementX * 0.003; this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch + e.movementY * 0.003)); } });
    (window as unknown as { __hev: unknown }).__hev = this.api();
    let last = performance.now();
    this.view.renderer.setAnimationLoop(() => { const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; this.frameTimes.push(dt * 1000); if (this.frameTimes.length > 36000) this.frameTimes.shift(); this.tick(this.frozen ? 0 : dt); });
  }
  tick(dt: number): void {
    for (let t = dt; t > 1e-6; t -= 1 / 60) this.sim.step(Math.min(t, 1 / 60));
    this.train.update(this.sim.player, dt); this.cab.update(this.sim.indicators, dt); this.view.setTime(this.sim.time);
    const seen = new Set<string>();
    for (const p of this.sim.traffic) { seen.add(p.id); let v = this.others.get(p.id); if (!v) { v = new TrainView(this.data.net, p); this.others.set(p.id, v); this.view.root.add(v.root); } v.update(p, dt); }
    for (const [id, v] of this.others) if (!seen.has(id)) { v.dispose(); this.others.delete(id); }
    this.placeCamera(); this.dyn.update(this.view.eye, dt, this.sim); this.view.render();
  }
  private m = new Matrix4(); private q = new Quaternion(); private e = new Vector3();
  private placeCamera(): void {
    const cam = this.view.camera, M = this.train.leadCar.matrix; let fov = 62;
    this.cab.setVisible(this.mode === 'cab'); this.train.setCabView(this.mode === 'cab');
    if (this.mode === 'free' && this.free) {
      const f = this.free; this.view.eye.set(f.x, f.h, -f.y); this.m.lookAt(this.view.eye, this.e.set(f.tx, f.th, -f.ty), new Vector3(0, 1, 0)); cam.quaternion.setFromRotationMatrix(this.m); fov = f.fov ?? 55;
    } else if (this.mode === 'outside') {
      const a = this.yaw + 0.5, r = 28; this.e.set(Math.sin(a) * r, 5 + this.pitch * 15, -Math.cos(a) * r).applyMatrix4(M); this.view.eye.copy(this.e); this.m.lookAt(this.e, new Vector3(0, 2, 8).applyMatrix4(M), new Vector3(0, 1, 0)); cam.quaternion.setFromRotationMatrix(this.m); fov = 50;
    } else {
      const cab = this.mode === 'cab'; this.e.set(cab ? CAB.eyeX : 0.3, cab ? CAB.eyeY : 2.1, cab ? CAB.eyeZ : 2).applyMatrix4(M); this.view.eye.copy(this.e);
      cam.quaternion.setFromRotationMatrix(this.m.extractRotation(M)).multiply(this.q.setFromAxisAngle(new Vector3(0, 1, 0), -this.yaw)).multiply(this.q.setFromAxisAngle(new Vector3(1, 0, 0), -this.pitch));
    }
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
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
      frames: () => g.frameTimes.splice(0),
    };
  }
}
