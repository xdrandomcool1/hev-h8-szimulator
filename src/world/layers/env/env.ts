// A környezeti rétegek közös, világonként egyszer felépített segédadatai: felszín (terep + utak), távolságok, területhasználat.
import type { WorldContext } from '../../context.ts';
import type { OsmArea, OsmWay, Tags } from '../../../core/types.ts';
import { smooth } from '../../../core/coords.ts';
import { Grid, inRing, lineDist, ringArea } from './geo.ts';
import { RoadNet } from './roadnet.ts';
import { Corridor } from './corridor.ts';

export interface Building { id: number; t: Tags; ring: number[]; holes: number[][]; area: number; x0: number; y0: number; x1: number; y1: number; cx: number; cy: number }
export type Cover = 'forest' | 'scrub' | 'farm' | 'meadow' | 'grass' | 'yard' | 'paved' | 'gravel' | 'orchard' | 'allotment' | 'water';
interface Poly { ring: number[]; holes: number[][]; kind: Cover; area: number; id: number; t: Tags }
interface TSeg { x: number; y: number; dx: number; dy: number; l2: number; main: boolean }
/** a terep fedettsége egy pontban: száraz gyep, szántó, erdőtalaj, murva, burkolt (a maradék zöld gyep) */
export type Weights = [number, number, number, number, number];

const kindOf = (t: Tags): Cover | null => {
  const l = t.landuse, n = t.natural, e = t.leisure, a = t.amenity;
  if (l === 'forest' || n === 'wood' || n === 'tree_group') return 'forest'; if (n === 'scrub' || n === 'shrubbery') return 'scrub'; if (n === 'water' || l === 'reservoir') return 'water';
  if (l === 'farmland' || l === 'plant_nursery') return 'farm'; if (l === 'meadow' || n === 'grassland') return 'meadow'; if (l === 'orchard' || l === 'vineyard') return 'orchard'; if (l === 'allotments') return 'allotment';
  if (l === 'grass' || l === 'cemetery' || l === 'recreation_ground' || l === 'flowerbed' || e === 'park' || e === 'garden' || e === 'common' || e === 'dog_park' || e === 'nature_reserve') return 'grass';
  if (l === 'residential' || l === 'education' || a === 'school' || a === 'kindergarten' || a === 'social_facility' || e === 'schoolyard') return 'yard';
  if (l === 'retail' || l === 'commercial') return 'paved'; if (l === 'industrial' || l === 'construction' || l === 'brownfield' || l === 'railway' || l === 'farmyard') return 'gravel';
  return null;
};
const W: Record<Cover, Weights> = { forest: [0.1, 0, 0.8, 0, 0], scrub: [0.45, 0, 0.25, 0.05, 0], farm: [0.12, 0.88, 0, 0, 0], meadow: [0.55, 0, 0, 0, 0], grass: [0.12, 0, 0, 0, 0], yard: [0.22, 0.02, 0, 0.05, 0.03], paved: [0.15, 0, 0, 0.15, 0.5], gravel: [0.3, 0, 0, 0.35, 0.12], orchard: [0.3, 0.2, 0, 0, 0], allotment: [0.2, 0.35, 0, 0.05, 0], water: [0.4, 0.2, 0, 0.2, 0] };

export class Env {
  readonly world: WorldContext; readonly roads: RoadNet; private corridor: Corridor; readonly buildings: Building[] = []; readonly polys: Poly[] = [];
  private bg = new Grid<Building>(32); private pg = new Grid<Poly>(64); private tg = new Grid<TSeg>(32); private tn = new Grid<TSeg>(16); private plat = new Grid<number[]>(32);
  constructor(world: WorldContext) {
    this.world = world; const F = world.osm.file, net = world.track;
    const seg = (xs: ArrayLike<number>, ys: ArrayLike<number>, st: number, main: boolean) => { for (let i = 0; i < xs.length - 1; i += st) { const j = Math.min(xs.length - 1, i + st), dx = xs[j] - xs[i], dy = ys[j] - ys[i], q = { x: xs[i], y: ys[i], dx, dy, l2: dx * dx + dy * dy || 1, main }; this.tg.add(q, Math.min(xs[i], xs[j]) - 210, Math.min(ys[i], ys[j]) - 210, Math.max(xs[i], xs[j]) + 210, Math.max(ys[i], ys[j]) + 210); this.tn.add(q, Math.min(xs[i], xs[j]) - 27, Math.min(ys[i], ys[j]) - 27, Math.max(xs[i], xs[j]) + 27, Math.max(ys[i], ys[j]) + 27); } };
    for (const t of [net.out, net.in]) seg(t.data.x, t.data.y, Math.max(1, Math.round(12 / t.data.step)), true);
    for (const a of net.aux) seg(a.x, a.y, 1, false);
    this.roads = new RoadNet(this); this.corridor = new Corridor(world);
    const addB = (id: number, t: Tags, ring: number[], holes: number[][]) => { if (ring.length < 8) return; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1]); } const b: Building = { id, t, ring, holes, area: Math.abs(ringArea(ring)), x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; this.buildings.push(b); this.bg.add(b, x0 - 12, y0 - 12, x1 + 12, y1 + 12); };
    const addP = (id: number, t: Tags, ring: number[], holes: number[][]) => { const kind = kindOf(t); if (!kind || ring.length < 8) return; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1]); } const p: Poly = { id, t, ring, holes, kind, area: Math.abs(ringArea(ring)) }; this.polys.push(p); this.pg.add(p, x0, y0, x1, y1); };
    for (const w of F.ways as OsmWay[]) { const n = w.p.length; if (w.t.building && w.t.building !== 'no') addB(w.i, w.t, w.p, []); else if (n > 8 && w.p[0] === w.p[n - 2] && w.p[1] === w.p[n - 1]) addP(w.i, w.t, w.p, []); if (w.t.railway === 'platform' || w.t.public_transport === 'platform') { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < n; i += 2) { x0 = Math.min(x0, w.p[i]); x1 = Math.max(x1, w.p[i]); y0 = Math.min(y0, w.p[i + 1]); y1 = Math.max(y1, w.p[i + 1]); } this.plat.add(w.p, x0 - 6, y0 - 6, x1 + 6, y1 + 6); } }
    for (const a of F.areas as OsmArea[]) a.o.forEach((o) => { const h = a.h.filter((q) => inRing(q[0], q[1], o)); if (a.t.building) addB(a.i, a.t, o, h); else addP(a.i, a.t, o, h); });
  }
  /** távolság a legközelebbi vágánytengelytől (210 m-ig, azon túl 999); main: csak a két fővágány */
  dTrack = (x: number, y: number, _max = 210, main = false): number => { const a = this.dt(this.tn.at(x, y), x, y, main); return a < 27 ? a : this.dt(this.tg.at(x, y), x, y, main); };
  private dt(l: TSeg[], x: number, y: number, main: boolean): number { let m = 999 * 999; for (const q of l) { if (main && !q.main) continue; let t = ((x - q.x) * q.dx + (y - q.y) * q.dy) / q.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - q.x - q.dx * t, ey = y - q.y - q.dy * t, d = ex * ex + ey * ey; if (d < m) m = d; } return Math.sqrt(m); }
  /** a kirajzolt terep magassága: talaj + az utakhoz igazítás */
  surf(x: number, y: number): number { const h = this.roads.conform(x, y, this.world.ground.heightAt(x, y)); return this.corridor.raise(x, y, h, () => smooth(0.3, 4, this.roads.edge(x, y)) * smooth(0.5, 5, this.dBuilding(x, y)) * smooth(0.5, 3, this.dPlatform(x, y))); }
  /** távolság a legközelebbi épülettől, 12 m-ig (azon túl 99); belül 0 */
  dBuilding(x: number, y: number, skip = 0): number { let m = 99; for (const b of this.bg.at(x, y)) { if (b.id === skip || x < b.x0 - m || x > b.x1 + m || y < b.y0 - m || y > b.y1 + m) continue; if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && inRing(x, y, b.ring)) return 0; const d = lineDist(x, y, b.ring); if (d < m) m = d; } return m; }
  buildingsIn(x0: number, y0: number, x1: number, y1: number): Building[] { return this.bg.in(x0, y0, x1, y1).filter((b) => b.cx >= x0 && b.cx < x1 && b.cy >= y0 && b.cy < y1); }
  dPlatform(x: number, y: number): number { let m = 99; for (const p of this.plat.at(x, y)) { if (p.length > 8 && inRing(x, y, p)) return 0; m = Math.min(m, lineDist(x, y, p)); } return m; }
  /** a pontot tartalmazó legkisebb területhasználati folt */
  poly(x: number, y: number): Poly | null { let r: Poly | null = null; for (const p of this.pg.at(x, y)) if ((!r || p.area < r.area) && inRing(x, y, p.ring) && !p.holes.some((h) => inRing(x, y, h))) r = p; return r; }
  polysIn(x0: number, y0: number, x1: number, y1: number): Poly[] { return this.pg.in(x0, y0, x1, y1); }
  /** beépítettség: épületek száma 120 m-en belül (durva) */
  private dens = new Map<number, number>();
  density(x: number, y: number): number { const i = Math.floor(x / 60), j = Math.floor(y / 60), k = (i + 4096) * 16384 + j + 4096; let v = this.dens.get(k); if (v === undefined) { v = this.bg.in(i * 60 - 60, j * 60 - 60, i * 60 + 120, j * 60 + 120).length; this.dens.set(k, v); } return v; }
  weights(x: number, y: number, dt: number): Weights {
    const p = this.poly(x, y), w = [...(p ? W[p.kind] : this.density(x, y) > 5 ? W.yard : W.scrub)] as Weights, to = (q: Weights, k: number) => { for (let i = 0; i < 5; i++) w[i] += (q[i] - w[i]) * k; };
    if (dt < 26) { to([0.6, 0, 0.05, 0.08, 0], smooth(26, 8, dt) * (p?.kind === 'paved' ? 0.4 : 0.8)); to([0.42, 0, 0.16, 0.16, 0], smooth(7.5, 4, dt)); /* B, fülkevideó: a zúzottkő mellett gyepes, barnás föld, nem murva */ }
    const e = this.roads.edge(x, y); if (e < 2.5) to([0.5, 0, 0, 0.3, 0], smooth(2.5, 0.4, e) * 0.75);
    if (this.density(x, y)) { const b = this.dBuilding(x, y); if (b < 3) to([0.2, 0, 0, 0.25, 0.4], smooth(3, 0.8, b) * 0.8); }
    return w;
  }
}
const cache = new WeakMap<WorldContext, Env>();
export function env(w: WorldContext): Env { let e = cache.get(w); if (!e) cache.set(w, (e = new Env(w))); return e; }
