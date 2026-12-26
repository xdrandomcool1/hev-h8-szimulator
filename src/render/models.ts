// Modelltár a példányosításhoz: kulcs → LOD-lista, és a modellhez tartozó lámpák. Gazdája a megjelenítés-munkás.
import { BufferGeometry, ConeGeometry, type Material, MeshStandardMaterial } from 'three';
export interface ModelLod { /** eddig a távolságig (m) látszik */ to: number; parts: { geometry: BufferGeometry; material: Material; cast?: boolean }[] }
/** Fényforrás a modell keretében (m). color: sRGB hex; intensity: 1 = szokásos utcai lámpa; range: m */
export interface ModelLamp { x: number; y: number; z: number; color?: number; intensity?: number; range?: number }
type Factory = () => ModelLod[];
const factories = new Map<string, Factory>(), cache = new Map<string, ModelLod[] | null>(), lamps = new Map<string, ModelLamp[]>();
export function registerModels(m: Record<string, Factory>, lights: Record<string, ModelLamp[]> = {}): void { for (const [k, f] of Object.entries(m)) factories.set(k, f); for (const [k, l] of Object.entries(lights)) lamps.set(k, l); }
export function getModel(key: string): ModelLod[] | null {
  let m = cache.get(key); if (m !== undefined) return m;
  const f = factories.get(key); if (!f) { console.warn('hiányzó modell:', key); cache.set(key, null); return null; }
  try { m = f(); } catch (e) { console.error('hibás modell:', key, e); m = null; }
  cache.set(key, m); return m;
}
export const getModelLamps = (key: string): ModelLamp[] | undefined => lamps.get(key);
export const modelKeys = (): string[] => [...factories.keys()];
registerModels({ tree: () => [{ to: 2500, parts: [{ geometry: new ConeGeometry(2.2, 8, 7).translate(0, 4.5, 0), material: new MeshStandardMaterial({ color: 0x3d5e2a, roughness: 1 }), cast: true }] }] });
