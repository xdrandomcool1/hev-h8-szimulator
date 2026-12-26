// ALAPVÁLTOZAT. Gazdája a terep-munkás.
import { Matrix4 } from 'three';
import type { Layer } from '../context.ts';
export const vegetationLayers: Layer[] = [{
  name: 'trees', kind: 'area',
  build({ chunk, world, b }) {
    const { x0, y0, size, ox, oy, oh } = chunk;
    for (const n of world.osm.in(world.osm.file.nodes, x0!, y0!, x0! + size!, y0! + size!)) if (n.t.natural === 'tree') b.inst('tree', new Matrix4().makeTranslation(n.x - ox, world.ground.heightAt(n.x, n.y) - oh, -(n.y - oy)), [0, 2500]);
  },
}];
