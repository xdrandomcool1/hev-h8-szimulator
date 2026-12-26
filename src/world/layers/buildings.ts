// ALAPVÁLTOZAT. Gazdája a terep-munkás.
import type { Layer } from '../context.ts';
import type { V2 } from '../../core/mesh.ts';
import { hash, rng } from '../../core/rng.ts';
export const buildingLayers: Layer[] = [{
  name: 'buildings', kind: 'area',
  build({ chunk, world, b }) {
    const { x0, y0, size, ox, oy, oh } = chunk;
    for (const w of world.osm.in(world.osm.file.ways, x0!, y0!, x0! + size!, y0! + size!)) {
      if (!w.t.building || w.t.building === 'roof' || w.p.length < 8) continue;
      const r = rng(hash(w.i)), bb = world.osm.bbox(w), g = world.ground.heightAt(bb.cx, bb.cy);
      const h = +(w.t.height ?? 0) || +(w.t['building:levels'] ?? 0) * 3 || (w.t.building === 'apartments' ? 15 : 3.5 + r() * 3);
      const ring: V2[] = []; for (let i = 0; i < w.p.length - 2; i += 2) ring.push([w.p[i] - ox, -(w.p[i + 1] - oy)]);
      b.color(0.6 + r() * 0.3, 0.55 + r() * 0.3, 0.5 + r() * 0.25).use('wall', [0, 1e9], true).prism(ring, g - 2 - oh, g + h - oh, { top: 'roof' });
    }
  },
}];
