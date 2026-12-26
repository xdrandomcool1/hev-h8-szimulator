// Anyagtár: kulcs → three-anyag. Minden terület a saját fájljában bővíti (registerMaterials). Gazdája a megjelenítés-munkás.
import { type Material, MeshStandardMaterial, type Texture } from 'three';
import './chunks.ts';
import { tiledStandard, wire } from './pbr.ts';

type Factory = () => Material;
const factories = new Map<string, Factory>(), cache = new Map<string, Material>();
export function registerMaterials(m: Record<string, Factory>): void { for (const [k, f] of Object.entries(m)) factories.set(k, f); }
export function getMaterial(key: string): Material {
  let m = cache.get(key);
  if (!m) {
    const f = factories.get(key), bad = () => new MeshStandardMaterial({ color: 0xff00ff, vertexColors: true }); if (!f) console.warn('hiányzó anyag:', key);
    try { m = (f ?? bad)(); } catch (e) { console.error('hibás anyag:', key, e); m = bad(); }
    m.name = key; cache.set(key, m);
  }
  return m;
}
export const materialKeys = (): string[] => [...factories.keys()];
/** A 'sign' kulcs darabonként saját atlaszt kap. */
export const signMaterial = (map: Texture): Material => new MeshStandardMaterial({ map, roughness: 0.55, vertexColors: true, name: 'sign' });
const flat = (color: number, roughness = 0.9, metalness = 0): Factory => () => new MeshStandardMaterial({ color, roughness, metalness, vertexColors: true });
const R = (n: string) => ({ map: `render/${n}_albedo.webp`, normalMap: `render/${n}_normal.webp`, ormMap: `render/${n}_orm.webp` });
registerMaterials({
  default: flat(0xbbbbbb), rail: flat(0x7a6a60, 0.4, 0.8), wall: flat(0xffffff), roof: flat(0x8a4a3a), metal: flat(0x5a6a60, 0.5, 0.5),
  grass: () => tiledStandard({ ...R('grass'), scale: 2, antiTile: 'stochastic', macro: { size: 34, amount: 0.24, hue: 0.35 } }),
  ballast: () => tiledStandard({ ...R('ballast'), scale: 1.2, antiTile: 'stochastic', macro: { size: 11, amount: 0.16, hue: 0.2 } }),
  asphalt: () => tiledStandard({ ...R('asphalt'), scale: 2, antiTile: 'stochastic', macro: { size: 9, amount: 0.2, rough: 0.05 }, layerBias: 1 }),
  concrete: () => tiledStandard({ ...R('concrete'), scale: 2.5, antiTile: 'stochastic', macro: { size: 7, amount: 0.14 } }),
  wire: () => wire({ radius: 0.006 }),
});
