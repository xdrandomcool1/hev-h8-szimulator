// Növényzet. Gazdája a terep-munkás. Részletek: env/trees.ts; modellek: src/render/mdl/envTrees.ts, envProps.ts; berendezés: env/props.ts
import type { Layer } from '../context.ts';
import { farTrees } from './env/far.ts';
import { props } from './env/props.ts';
import { trees } from './env/trees.ts';
export const vegetationLayers: Layer[] = [{ name: 'trees', kind: 'area', build: trees }, { name: 'props', kind: 'area', build: props }, { name: 'fartrees', kind: 'global', build: farTrees }];
