// Anyagok: épületek és berendezés. Kulcs: env (textúratömb, a réteget az UV hordozza; lásd src/world/layers/env/tex.ts)
import { registerMaterials } from '../materials.ts';
import { envMaterial } from './envArray.ts';
registerMaterials({ env: () => envMaterial({ macro: 0.14 }) });
