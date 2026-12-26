// Terep. Gazdája a terep-munkás. Részletek: env/ground.ts, env/env.ts
import type { Layer } from '../context.ts';
import { farTerrain, terrain } from './env/ground.ts';
export const terrainLayers: Layer[] = [
  { name: 'terrain', kind: 'area', build: (i) => { terrain(i, 0); terrain(i, 1); } },
  { name: 'far', kind: 'global', build: farTerrain },
];
