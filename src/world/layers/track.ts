// ALAPVÁLTOZAT. Gazdája a pálya-munkás.
import type { Layer } from '../context.ts';
import type { V2, V3 } from '../../core/mesh.ts';

const railProfile: V2[] = [[-0.036, -0.16], [0.036, -0.16], [0.036, 0], [-0.036, 0]];
export const trackLayers: Layer[] = [{
  name: 'track', kind: 'line',
  build({ chunk, world, b }) {
    const { ox, oy, oh } = chunk;
    for (const t of [world.track.out, world.track.in]) {
      let s0 = world.track.fromKm(t.id, chunk.km0!), s1 = world.track.fromKm(t.id, chunk.km1!); if (s1 < s0) [s0, s1] = [s1, s0];
      const n = Math.max(1, Math.round((s1 - s0) / 5)), L: V3[] = [], R: V3[] = [], C: V3[] = [];
      for (let i = 0; i <= n; i++) { const p = t.at(s0 + ((s1 - s0) * i) / n), sx = Math.sin(p.heading), cx = Math.cos(p.heading); const q = (d: number, h: number): V3 => [p.x + sx * d - ox, p.h + h - oh, -(p.y - cx * d - oy)]; L.push(q(-0.7535, 0)); R.push(q(0.7535, 0)); C.push(q(0, 0)); }
      b.use('rail', [0, 1500], false).sweep(railProfile, L, { caps: false }).sweep(railProfile, R, { caps: false });
      b.use('ballast', [0, 1e9], false).sweep([[2.6, -0.75], [1.7, -0.2], [-1.7, -0.2], [-2.6, -0.75]], C, { closed: false });
    }
  },
}];
