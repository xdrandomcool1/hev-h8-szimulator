// Önálló MXA-nézegető a modell összevetéséhez: egyenes vagy íves próbapálya, nap, ég-környezet. A tools/vehicle/shots.ts vezérli.
import { ACESFilmicToneMapping, BackSide, BoxGeometry, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { loadTrainAssets, TrainView } from '../../src/vehicle/train.ts';
import { TrackPath } from '../../src/core/track.ts';
import type { TrackLineData, TrainPose } from '../../src/core/types.ts';

const canvas = document.getElementById('c') as HTMLCanvasElement, r = new WebGLRenderer({ canvas, antialias: true }); r.setSize(innerWidth, innerHeight, false); r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 0.9; r.outputColorSpace = SRGBColorSpace;
const scene = new Scene(), cam = new PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 2000), sunDir = new Vector3(0.5, 0.55, 0.6).normalize();
const sky = new Mesh(new SphereGeometry(900, 32, 16), new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms: { s: { value: sunDir } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec3 d; uniform vec3 s; void main(){ vec3 n = normalize(d); float h = n.y; vec3 c = h > 0. ? mix(vec3(.75,.84,.95), vec3(.16,.34,.72), pow(h, .5)) : mix(vec3(.33,.34,.28), vec3(.16,.15,.13), min(1., -h * 3.)); if (h > -.02 && h < .10) c = mix(vec3(.12,.17,.09), c, smoothstep(.02 + .05 * abs(sin(atan(n.x, n.z) * 9.)) * abs(sin(atan(n.x, n.z) * 23.)), .10, h)); c += vec3(1.,.9,.75) * pow(max(0., dot(n, s)), 400.) * 30.; gl_FragColor = vec4(c, 1.); }' }));
scene.add(sky); const pm = new PMREMGenerator(r), envScene = new Scene(); envScene.add(sky.clone()); scene.environment = pm.fromScene(envScene, 0, 1, 3000).texture; scene.environmentIntensity = 0.75;
const sun = new DirectionalLight(0xfff0dc, 3.4), hemi = new HemisphereLight(0xcfe3ff, 0x6b6a55, 0.25); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 200 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target, hemi);
const ground = new Mesh(new PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x77716a, roughness: 1 })); ground.position.y = -0.19; ground.receiveShadow = true; scene.add(ground);

/** próbapálya: kelet felé induló egyenes, majd R sugarú ív */
function track(R: number, cant: number): TrackLineData { const n = 401, x: number[] = [], y: number[] = [], c: number[] = []; for (let i = 0; i < n; i++) { if (!R) { x.push(0); y.push(i); } else { const a = i / R; x.push(R - R * Math.cos(a)); y.push(R * Math.sin(a)); } c.push(cant); } return { id: 'out', length: n - 1, step: 1, x, y, h: x.map(() => 0), cant: c, speed: [[0, 400, 60]], structures: [], stops: [] }; }
let rails: Mesh | null = null, view: TrainView | null = null, pose: TrainPose;
function buildRails(p: TrackPath): void {
  rails?.removeFromParent(); const v: number[] = [], ix: number[] = []; const add = (g: BoxGeometry, s: number, lat: number) => { const m = p.frame(s, lat, 0); g.applyMatrix4(m); const o = v.length / 3; v.push(...(g.getAttribute('position').array as unknown as number[])); ix.push(...Array.from(g.index!.array, (q) => q + o)); };
  for (let s = 80; s < 260; s += 1) for (const q of [-1, 1]) add(new BoxGeometry(0.067, 0.15, 1.01).translate(0, -0.075, 0), s, q * 0.751); for (let s = 80; s < 260; s += 0.65) add(new BoxGeometry(2.5, 0.12, 0.24).translate(0, -0.2, 0), s, 0);
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(v, 3)); g.setIndex(ix); const f = g.toNonIndexed(); f.computeVertexNormals(); rails = new Mesh(f, new MeshStandardMaterial({ color: 0x6b5a50, roughness: 0.6, metalness: 0.3 })); rails.castShadow = rails.receiveShadow = true; scene.add(rails);
}
interface Shot { /** kamera a vezető kocsi (vagy car) keretében */ at: [number, number, number]; to: [number, number, number]; fov?: number; car?: number; pose?: Partial<TrainPose> & { livery?: 'dark' | 'turquoise'; units?: 1 | 2; numbers?: string[] }; cab?: boolean; sun?: [number, number, number]; R?: number; cant?: number; bg?: string; env?: number; exposure?: number; lod?: number; roll?: number }
(window as unknown as { __shot: unknown }).__shot = (s: Shot) => {
  const path = new TrackPath(track(s.R ?? 0, s.cant ?? 0)); buildRails(path); view?.dispose();
  const { livery = 'turquoise', units = 1, numbers = ['911', '912'], ...rest } = s.pose ?? {};
  pose = { id: 'player', spec: { units, livery, numbers }, track: 'out', s: 210, dir: 1, speed: 0, doorL: 0, doorR: 0, headlight: 1, tail: true, interiorLight: true, panto: 1, destination: 'Gödöllő', brakeLamp: false, parkingBrake: false, ...rest };
  view = new TrainView({ path: () => path } as never, pose); view.setCabView(!!s.cab); view.update(pose, 0); scene.add(view.root); scene.updateMatrixWorld(true);
  if (s.lod !== undefined) for (const u of view.units) { u.lod.autoUpdate = false; u.lod.levels.forEach((l, i) => (l.object.visible = i === s.lod)); }
  const M = view.cars[s.car ?? 0].matrix, e = new Vector3(...s.at).applyMatrix4(M), t = new Vector3(...s.to).applyMatrix4(M); cam.position.copy(e); cam.fov = s.fov ?? 50; cam.updateProjectionMatrix(); cam.lookAt(t); if (s.roll) cam.rotateZ(s.roll);
  sunDir.set(...(s.sun ?? [0.5, 0.55, 0.6])).transformDirection(M).normalize(); const c = new Vector3(0, 0, 18).applyMatrix4(view.cars[0].matrix); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 80);
  scene.environmentIntensity = s.env ?? 0.75; r.toneMappingExposure = s.exposure ?? 0.9; scene.background = s.bg ? new Color(s.bg) : null; r.render(scene, cam); r.render(scene, cam);
  return { calls: r.info.render.calls, triangles: r.info.render.triangles };
};
void MeshBasicMaterial; await loadTrainAssets(); (window as unknown as { __ready: boolean }).__ready = true;
