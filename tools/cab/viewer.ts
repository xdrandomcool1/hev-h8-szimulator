// Önálló fülkenéző a gyors javítókörökhöz (a játék többi része nélkül): egyszerű ég, talaj, sínek. A tools/cab/shot.ts nyitja meg.
import { ACESFilmicToneMapping, BoxGeometry, Color, DirectionalLight, Fog, Group, HemisphereLight, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, Vector2, WebGLRenderer } from 'three';
import { CabView, loadCabAssets } from '../../src/cab/cab.ts';
import { Controls, type Indicators, type LampId } from '../../src/sim/contract.ts';

const canvas = document.getElementById('c') as HTMLCanvasElement, r = new WebGLRenderer({ canvas, antialias: true }); r.setSize(innerWidth, innerHeight, false); canvas.style.width = '100%'; r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 0.9;
const scene = new Scene(); scene.background = new Color(0xa9c6e3); scene.fog = new Fog(0xb8cbdd, 200, 1500); const hemi = new HemisphereLight(0xcfe3ff, 0x6b6a55, 1.1), sun = new DirectionalLight(0xfff2dd, 3.2); scene.add(hemi, sun, sun.target);
const world = new Group(), std = (c: number, ro = 0.9) => new MeshStandardMaterial({ color: c, roughness: ro }); scene.add(world);
const gr = new Mesh(new PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), std(0x5f7a3c)); gr.position.y = -0.35; world.add(gr); const bal = new Mesh(new BoxGeometry(9, 0.3, 1200), std(0x8a857b)); bal.position.set(2.2, -0.3, -400); world.add(bal);
for (const x of [-0.75, 0.75, 3.7, 5.2]) { const q = new Mesh(new BoxGeometry(0.07, 0.15, 1200), std(0x7a6f66, 0.4)); q.position.set(x, -0.075, -400); world.add(q); }
for (let i = 0; i < 260; i++) for (const x of [0, 4.45]) { const q = new Mesh(new BoxGeometry(2.5, 0.12, 0.25), std(0xa39c90)); q.position.set(x, -0.2, 10 - i * 0.62); world.add(q); }
for (let i = 0; i < 60; i++) for (const s of [-1, 1]) { const q = new Mesh(new BoxGeometry(5, 4 + ((i * 7) % 5), 6), std(0x3d5a2a)); q.position.set(s * (14 + ((i * 13) % 7)), 1.5, 20 - i * 9); world.add(q); }
await loadCabAssets(); const controls = new Controls(), cab = new CabView(controls), car = new Group(); car.add(cab.root); scene.add(car);
const ind: Indicators = { speedKmh: 0, speedLimitKmh: 60, motorCurrent: 0, brakeCurrent: 0, lineVoltage: 1100, mainReservoir: 8, brakePipe: 5, brakeCylinder: 0, notch: 0, mode: '0', odometerM: 12, clock: '14:07', lamps: {} as Record<LampId, boolean>, display: 'Gödöllő', nextStop: 'Mogyoród' };
const cam = new PerspectiveCamera(62, innerWidth / innerHeight, 0.05, 5000); scene.add(cam);
export interface ViewSpec { pos: number[]; rot: number[][]; fov: number; sun?: [number, number]; night?: number; controls?: Record<string, number>; ind?: Partial<Indicators>; lamps?: Record<string, boolean>; rain?: number; hover?: [number, number] }
const api = {
  cab, controls, ind, renderer: r, scene, cam,
  show(s: ViewSpec) {
    const c = s.rot; new Matrix4().set(c[0][0], c[0][1], c[0][2], s.pos[0], c[1][0], c[1][1], c[1][2], s.pos[1], c[2][0], c[2][1], c[2][2], s.pos[2], 0, 0, 0, 1).decompose(cam.position, cam.quaternion, cam.scale); cam.fov = s.fov; cam.updateProjectionMatrix();
    const [az, el] = s.sun ?? [40, 45], a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, n = s.night ?? 0; sun.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(100); sun.intensity = n ? 0 : 3.2; hemi.intensity = n ? 0.02 : 1.1; (scene.background as Color).set(n ? 0x05070c : 0xa9c6e3); (scene.fog as Fog).color.copy(scene.background as Color);
    for (const [k, v] of Object.entries(s.controls ?? {})) controls.set(k as never, v); Object.assign(ind, s.ind ?? {}); ind.lamps = { ...(s.lamps ?? {}) } as never; cab.setRain(s.rain ?? 0);
    for (let i = 0; i < 80; i++) cab.update(ind, 0.05); cab.hover(null);
    if (s.hover) { scene.updateMatrixWorld(true); const rc = new Raycaster(); rc.setFromCamera(new Vector2(...s.hover), cam); const h = cab.hover(rc.ray); console.warn('hover', JSON.stringify(h && { id: h.id, label: h.label, state: h.state })); }
    r.render(scene, cam); cab.update(ind, 0); r.render(scene, cam); const full = { calls: r.info.render.calls, tris: r.info.render.triangles }; world.visible = false; r.render(scene, cam); const own = { calls: r.info.render.calls, tris: r.info.render.triangles }; world.visible = true; r.render(scene, cam); return { full, own };
  },
};
(window as unknown as { __cab: typeof api }).__cab = api;
