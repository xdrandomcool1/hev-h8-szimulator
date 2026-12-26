// Anyagtár: kulcs → three-anyag. Minden terület a saját fájljában bővíti (registerMaterials). ALAPVÁLTOZAT, gazdája a megjelenítés-munkás.
import { DoubleSide, type Material, MeshStandardMaterial, type Texture } from 'three';

type Factory = () => Material;
const factories = new Map<string, Factory>(), cache = new Map<string, Material>();
export function registerMaterials(m: Record<string, Factory>): void { for (const [k, f] of Object.entries(m)) factories.set(k, f); }
export function getMaterial(key: string): Material {
  let m = cache.get(key);
  if (!m) { const f = factories.get(key); if (!f) console.warn('hiányzó anyag:', key); m = (f ?? (() => new MeshStandardMaterial({ color: 0xff00ff, vertexColors: true })))(); m.name = key; cache.set(key, m); }
  return m;
}
/** A 'sign' kulcs darabonként saját atlaszt kap. */
export const signMaterial = (map: Texture): Material => new MeshStandardMaterial({ map, roughness: 0.55, vertexColors: true, name: 'sign' });
const flat = (color: number, roughness = 0.9, metalness = 0, side?: typeof DoubleSide): Factory => () => new MeshStandardMaterial({ color, roughness, metalness, vertexColors: true, ...(side ? { side } : {}) });
registerMaterials({
  default: flat(0xbbbbbb), grass: flat(0x5d7a3a), ballast: flat(0x8b8680), rail: flat(0x7a6a60, 0.4, 0.8), wall: flat(0xffffff), roof: flat(0x8a4a3a),
  asphalt: flat(0x4a4a4c), concrete: flat(0xa8a49c), metal: flat(0x5a6a60, 0.5, 0.5),
});
