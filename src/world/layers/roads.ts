// ALAPVÁLTOZAT. Gazdája a terep-munkás.
import type { Layer } from '../context.ts';
import type { V3 } from '../../core/mesh.ts';
const WIDTH: Record<string, number> = { primary: 7.5, secondary: 7, tertiary: 6.5, residential: 5.5, service: 4, footway: 2, cycleway: 2.2, path: 1.5, motorway: 11 };
export const roadLayers: Layer[] = [{
  name: 'roads', kind: 'area',
  build({ chunk, world, b }) {
    const { x0, y0, size, ox, oy, oh } = chunk;
    for (const w of world.osm.in(world.osm.file.ways, x0!, y0!, x0! + size!, y0! + size!)) {
      const hw = WIDTH[w.t.highway]; if (!hw || w.t.bridge || w.t.tunnel) continue;
      const P: V3[] = [];
      for (let i = 0; i < w.p.length - 2; i += 2) { const dx = w.p[i + 2] - w.p[i], dy = w.p[i + 3] - w.p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 8)); for (let k = 0; k < n; k++) { const x = w.p[i] + (dx * k) / n, y = w.p[i + 1] + (dy * k) / n; P.push([x - ox, world.ground.heightAt(x, y) + 0.06 - oh, -(y - oy)]); } }
      const l = w.p.length; P.push([w.p[l - 2] - ox, world.ground.heightAt(w.p[l - 2], w.p[l - 1]) + 0.06 - oh, -(w.p[l - 1] - oy)]);
      b.use('asphalt', [0, 1e9], false).sweep([[hw / 2, 0], [-hw / 2, 0]], P, { closed: false });
    }
  },
}];
