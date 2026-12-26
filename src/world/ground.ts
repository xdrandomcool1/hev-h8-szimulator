// Terepmagasság: EGYETLEN forrás minden réteg számára. A terep igazodik a pályához, nem fordítva.
// ALAPVÁLTOZAT (1. mérföldkő). Gazdája a terep-munkás.
import type { TrackNetwork } from '../core/track.ts';
import { clamp, lerp, smooth } from '../core/coords.ts';

export interface DemMeta { x0: number; y0: number; step: number; nx: number; ny: number }

export class Ground {
  private dem: Float32Array; readonly meta: DemMeta; private net: TrackNetwork;
  constructor(meta: DemMeta, raw: Uint16Array, net: TrackNetwork) {
    this.meta = meta; this.net = net;
    const { nx, ny } = meta;
    let v = Float32Array.from(raw, (q) => q / 100);
    for (let pass = 0; pass < 2; pass++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const o = new Float32Array(v.length);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        let a = 0, w = 0;
        for (let k = -2; k <= 2; k++) { const ii = i + dx * k, jj = j + dy * k; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const q = 3 - Math.abs(k); a += v[jj * nx + ii] * q; w += q; }
        o[j * nx + i] = a / w;
      }
      v = o;
    }
    this.dem = v;
  }
  /** simított domborzat a pálya hatása nélkül */
  raw(x: number, y: number): number {
    const { x0, y0, step, nx, ny } = this.meta;
    const fx = clamp((x - x0) / step, 0, nx - 1.001), fy = clamp((y - y0) / step, 0, ny - 1.001);
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, d = this.dem, k = j * nx + i;
    return lerp(lerp(d[k], d[k + 1], u), lerp(d[k + nx], d[k + nx + 1], u), v);
  }
  /** a kész terepfelszín magassága (m Bf.) */
  heightAt(x: number, y: number): number {
    const t = this.raw(x, y);
    const p = this.net.out.project(x, y, 160);
    if (!p) return t;
    const th = this.net.out.at(p.s).h - 0.75;
    // a két vágány közepe kb. 2,2 m-rel jobbra van a kifelé vágánytól
    const d = Math.abs(p.d - 2.2);
    return lerp(th, t, smooth(9, 140, d));
  }
  normalAt(x: number, y: number, e = 1): [number, number, number] {
    const dx = this.heightAt(x + e, y) - this.heightAt(x - e, y), dy = this.heightAt(x, y + e) - this.heightAt(x, y - e);
    const l = Math.hypot(dx, dy, 2 * e);
    return [-dx / l, (2 * e) / l, dy / l];
  }
}
