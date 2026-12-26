// ALAPVÁLTOZAT. Gazdája a terep-munkás.
import type { Layer } from '../context.ts';
export const terrainLayers: Layer[] = [{
  name: 'terrain', kind: 'area',
  build({ chunk, world, b }) {
    const n = 50, st = chunk.size! / n, ids: number[] = []; b.use('grass', [0, 1e9], false);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = chunk.x0! + i * st, y = chunk.y0! + j * st; ids.push(b.vert([x - chunk.ox, world.ground.heightAt(x, y) - chunk.oh, -(y - chunk.oy)], world.ground.normalAt(x, y, 5), x, y)); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = ids[j * (n + 1) + i], c = ids[j * (n + 1) + i + 1], d = ids[(j + 1) * (n + 1) + i], e = ids[(j + 1) * (n + 1) + i + 1]; b.idx(a, c, e); b.idx(a, e, d); }
  },
}, {
  name: 'far', kind: 'global',
  build({ chunk, world, b }) {
    const { x0, y0, step, nx, ny } = world.ground.meta, k = 6, ids: number[] = []; b.use('grass', [0, 1e9], false); let w = 0;
    for (let j = 0; j < ny; j += k) { w = 0; for (let i = 0; i < nx; i += k) { const x = x0 + i * step, y = y0 + j * step; const near = world.track.out.project(x, y, 420); ids.push(b.vert([x - chunk.ox, world.ground.raw(x, y) - (near ? 12 : 1.5) - chunk.oh, -(y - chunk.oy)], [0, 1, 0], x, y)); w++; } }
    for (let j = 0; j + w < ids.length; j += w) for (let i = 0; i < w - 1; i++) { b.idx(ids[j + i], ids[j + i + 1], ids[j + w + i + 1]); b.idx(ids[j + i], ids[j + w + i + 1], ids[j + w + i]); }
  },
}];
