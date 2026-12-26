// Modelltár a példányosításhoz: kulcs → LOD-lista. ALAPVÁLTOZAT, gazdája a megjelenítés-munkás.
import { BufferGeometry, ConeGeometry, type Material, MeshStandardMaterial } from 'three';
export interface ModelLod { /** eddig a távolságig (m) látszik */ to: number; parts: { geometry: BufferGeometry; material: Material; cast?: boolean }[] }
type Factory = () => ModelLod[];
const factories = new Map<string, Factory>(), cache = new Map<string, ModelLod[]>();
export function registerModels(m: Record<string, Factory>): void { for (const [k, f] of Object.entries(m)) factories.set(k, f); }
export function getModel(key: string): ModelLod[] | null {
  let m = cache.get(key); if (m) return m;
  const f = factories.get(key); if (!f) { console.warn('hiányzó modell:', key); return null; }
  cache.set(key, (m = f())); return m;
}
registerModels({ tree: () => [{ to: 2500, parts: [{ geometry: new ConeGeometry(2.2, 8, 7).translate(0, 4.5, 0), material: new MeshStandardMaterial({ color: 0x3d5e2a, roughness: 1 }), cast: true }] }] });
