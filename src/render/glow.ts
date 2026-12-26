// Távoli lámpák fénypontja éjjel: egyetlen pontrajzolás az összes betöltött lámpának.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, type Scene, ShaderMaterial, Sphere, Vector3 } from 'three';
import { HEV } from './shared.ts';
import type { LampSet } from './lights.ts';
const MAX = 4096;
export class LampGlow {
  private p: Points; private pos = new Float32Array(MAX * 3); private col = new Float32Array(MAX * 3); private n = 0; private ver = -1; private o = new Vector3(NaN, 0, 0); private c = new Color();
  constructor(scene: Scene) {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(this.pos, 3)); g.setAttribute('color', new BufferAttribute(this.col, 3)); g.boundingSphere = new Sphere(new Vector3(), Infinity);
    this.p = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false, uniforms: { hevRes: HEV.hevRes, hevNight: HEV.hevNight }, vertexShader: 'attribute vec3 color; uniform vec2 hevRes; varying vec3 vC; varying float vF; void main() { vC = color; vec4 m = viewMatrix * vec4(position, 1.0); float d = -m.z; gl_Position = projectionMatrix * m; float px = hevRes.y * projectionMatrix[1][1] * 0.5; float s = 1.5 / max(d, 0.1) * px; gl_PointSize = clamp(s, 2.5, 90.0); vF = clamp(s / 2.5, 0.0, 1.0) * exp(-d * 0.00035) * smoothstep(3.0, 12.0, d); }', fragmentShader: 'varying vec3 vC; varying float vF; uniform float hevNight; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (a * a * 0.45 + smoothstep(0.32, 0.05, r) * 0.9) * vF * hevNight, 1.0); }' }));
    this.p.frustumCulled = false; this.p.renderOrder = 20; this.p.name = 'lámpafények'; this.p.matrixAutoUpdate = false; this.p.visible = false; scene.add(this.p);
  }
  update(l: LampSet, _eye: Vector3, origin: Vector3, night: number): void {
    this.p.visible = night > 0.02 && l.version > 0; if (!this.p.visible) return;
    if (l.version !== this.ver || !origin.equals(this.o)) { this.ver = l.version; this.o.copy(origin); let i = 0; for (const a of l.all()) { if (i >= MAX) break; this.pos[i * 3] = a.x - origin.x; this.pos[i * 3 + 1] = a.y - origin.y; this.pos[i * 3 + 2] = a.z - origin.z; this.c.setHex(a.color); this.col[i * 3] = this.c.r * a.intensity; this.col[i * 3 + 1] = this.c.g * a.intensity; this.col[i * 3 + 2] = this.c.b * a.intensity; i++; } this.n = i; for (const k of ['position', 'color']) { const at = this.p.geometry.attributes[k] as BufferAttribute; at.clearUpdateRanges(); at.addUpdateRange(0, i * 3); at.needsUpdate = true; } }
    this.p.geometry.setDrawRange(0, this.n);
  }
}
