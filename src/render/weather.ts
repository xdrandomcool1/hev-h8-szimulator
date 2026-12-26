// Időjárás: felhőzet, napfény, látótávolság és esőcsíkok. A levegő és az ég színe továbbra is a légkörszámításból jön.
import { BufferAttribute, BufferGeometry, LineSegments, NormalBlending, type Scene, ShaderMaterial, Sphere, Vector3 } from 'three';
import type { SkySystem } from './sky.ts';
import { HEV } from './shared.ts';

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'fog';
export const WEATHER: Record<WeatherKind, { name: string; cover: number; cirrus: number; sun: number; fog: number; rain: number; wet: number }> = {
  clear: { name: 'Derült', cover: 0.48, cirrus: 0.8, sun: 1, fog: 1, rain: 0, wet: 0 },
  cloudy: { name: 'Borult', cover: 1.4, cirrus: 1, sun: 0.1, fog: 2, rain: 0, wet: 0 },
  rain: { name: 'Eső', cover: 1.5, cirrus: 1, sun: 0.02, fog: 4.5, rain: 1, wet: 1 },
  fog: { name: 'Köd', cover: 1.5, cirrus: 1, sun: 0.02, fog: 42, rain: 0, wet: 0.35 },
};
const N = 2600, BOX = 26, B = BOX.toFixed(1), H = (BOX / 2).toFixed(1);

/** Esőcsíkok egy, a kamerával együtt mozgó dobozban; egyetlen rajzolási hívás. */
export class Rain {
  private m: LineSegments;
  private u = { uEye: { value: new Vector3() }, uNear: { value: 2.6 }, uVel: { value: new Vector3() }, hevTime: HEV.hevTime, hevNight: HEV.hevNight };
  constructor(scene: Scene) {
    const p = new Float32Array(N * 6), e = new Float32Array(N * 2); let s = 7;
    const r = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) { const a = [r(), r(), r()]; p.set(a, i * 6); p.set(a, i * 6 + 3); e[i * 2 + 1] = 1; }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('aEnd', new BufferAttribute(e, 1)); g.boundingSphere = new Sphere(new Vector3(), Infinity);
    this.m = new LineSegments(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: NormalBlending, toneMapped: false, fog: false, uniforms: this.u,
      vertexShader: `attribute float aEnd; uniform vec3 uEye, uVel; uniform float hevTime, uNear; varying float vA;
void main() {
  vec3 fall = vec3(0.6, -8.5, 0.3), q = position * ${B} + fall * hevTime;
  q = mod(q - uEye, ${B}) - ${H}; float d = length(q);
  q += (fall - uVel) * 0.022 * aEnd;
  vA = smoothstep(uNear, uNear + 1.0, d) * smoothstep(${H}, 7.0, d) * mix(0.34, 0.10, aEnd);
  gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + q, 1.0);
}`,
      fragmentShader: 'varying float vA; uniform float hevNight; void main() { gl_FragColor = vec4(mix(vec3(0.80, 0.85, 0.90), vec3(0.30, 0.31, 0.34), hevNight), vA); }',
    }));
    this.m.frustumCulled = false; this.m.renderOrder = 19; this.m.visible = false; this.m.name = 'eső'; this.m.matrixAutoUpdate = false; scene.add(this.m);
  }
  /** near: ennél közelebb nincs csepp (a fülkében, utastérben ne essen); vel: a kamera sebessége, m/s */
  update(on: number, eye: Vector3, near: number, vel: Vector3): void {
    this.m.visible = on > 0; if (!on) return;
    this.u.uEye.value.set(eye.x % 5200, eye.y % 5200, eye.z % 5200); this.u.uNear.value = near; this.u.uVel.value.copy(vel).clampLength(0, 22);
  }
}
export function applyWeather(sky: SkySystem, k: WeatherKind): void {
  const w = WEATHER[k]; sky.sunCut = w.sun; sky.fogMul = w.fog; sky.envMul = 1 + (1 - w.sun) * 0.3; sky.setClouds(w.cover, w.cirrus); HEV.hevWet.value = w.wet;
}
