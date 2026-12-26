// Növényzet. Gazdája a terep-munkás. Részletek: env/trees.ts; modellek: src/render/mdl/envTrees.ts
import type { Layer } from '../context.ts';
import { trees } from './env/trees.ts';
export const vegetationLayers: Layer[] = [{ name: 'trees', kind: 'area', build: trees }];
