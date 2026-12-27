// Példányosítható modellek: növényzet (envTrees.ts) és utcai berendezés (envProps.ts). Gazdája a terep-munkás.
import { registerModels } from '../models.ts';
import { treeModels } from './envTrees.ts';
import { propModels } from './envProps.ts';
registerModels(treeModels);
registerModels(propModels, { env_lamp: [{ x: 0, y: 9.2, z: -1.75, color: 0xffd9a0, intensity: 1.6, range: 26 }] });
