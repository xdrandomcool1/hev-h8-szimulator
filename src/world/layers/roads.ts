// Utak, hidak a vágány felett, burkolt felületek. Gazdája a terep-munkás. Részletek: env/roadnet.ts (hálózat, magasság), env/roads.ts (rajz)
import type { Layer } from '../context.ts';
import { roads } from './env/roads.ts';
export const roadLayers: Layer[] = [{ name: 'roads', kind: 'area', build: roads }];
