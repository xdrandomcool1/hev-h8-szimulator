// A rétegek közös környezete. Workerben és Node-ban (teszt) is felépíthető.
import type { ChunkSpec, OsmArea, OsmFile, OsmNode, OsmWay, StationData, TrackFile } from '../core/types.ts';
import { TrackNetwork } from '../core/track.ts';
import { Ground, type DemMeta } from './ground.ts';
import { MeshBuilder } from '../core/mesh.ts';
import { SignAtlas } from '../core/signs.ts';

export const LINE_CHUNK = 500, AREA_TILE = 500, CORRIDOR = 330;

export interface WorldData { track: TrackFile; demMeta: DemMeta; dem: Uint16Array; osm: OsmFile; stations: StationData[] }

interface Item { x0: number; y0: number; x1: number; y1: number; cx: number; cy: number }
/** Térbeli index az OSM-elemekhez. */
export class OsmIndex {
  readonly file: OsmFile; private box = new Map<object, Item>(); private wayById = new Map<number, OsmWay>();
  constructor(f: OsmFile) {
    this.file = f;
    const bb = (p: number[]): Item => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); } return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; };
    for (const w of f.ways) { this.box.set(w, bb(w.p)); this.wayById.set(w.i, w); }
    for (const a of f.areas) this.box.set(a, bb(a.o.flat()));
    for (const n of f.nodes) this.box.set(n, { x0: n.x, y0: n.y, x1: n.x, y1: n.y, cx: n.x, cy: n.y });
  }
  way(id: number): OsmWay | undefined { return this.wayById.get(id); }
  bbox(o: OsmNode | OsmWay | OsmArea): Item { return this.box.get(o)!; }
  /** mode 'touch': belelóg a téglalapba; 'own': a befoglaló középpontja van benne (minden elem pontosan egy csempéhez tartozik) */
  in<T extends OsmNode | OsmWay | OsmArea>(list: T[], x0: number, y0: number, x1: number, y1: number, mode: 'touch' | 'own' = 'own'): T[] {
    return list.filter((o) => { const b = this.box.get(o)!; return mode === 'own' ? b.cx >= x0 && b.cx < x1 && b.cy >= y0 && b.cy < y1 : b.x1 >= x0 && b.x0 <= x1 && b.y1 >= y0 && b.y0 <= y1; });
  }
}

export class WorldContext {
  readonly track: TrackNetwork; readonly ground: Ground; readonly osm: OsmIndex; readonly stations: StationData[]; readonly data: WorldData;
  readonly chunks: ChunkSpec[];
  constructor(d: WorldData) {
    this.data = d; this.track = new TrackNetwork(d.track); this.ground = new Ground(d.demMeta, d.dem, this.track); this.osm = new OsmIndex(d.osm); this.stations = d.stations;
    this.chunks = listChunks(this.track);
  }
}
export function listChunks(net: TrackNetwork): ChunkSpec[] {
  const out: ChunkSpec[] = [{ id: 'global', kind: 'global', ox: 8000, oy: 5000, oh: 200, radius: 1e9 }];
  const L = net.out.length, tiles = new Map<string, ChunkSpec>();
  for (let i = 0; i * LINE_CHUNK < L; i++) {
    const km0 = i * LINE_CHUNK, km1 = Math.min(L, km0 + LINE_CHUNK), p = net.out.at((km0 + km1) / 2);
    out.push({ id: `l${i}`, kind: 'line', ox: Math.round(p.x), oy: Math.round(p.y), oh: Math.round(p.h), km0, km1, radius: 290 });
  }
  for (let s = -300; s <= L + 300; s += 50) {
    const p = net.out.at(s);
    for (let ax = -CORRIDOR; ax <= CORRIDOR; ax += CORRIDOR / 2) for (let ay = -CORRIDOR; ay <= CORRIDOR; ay += CORRIDOR / 2) {
      if (Math.hypot(ax, ay) > CORRIDOR * 1.01) continue;
      const ix = Math.floor((p.x + ax) / AREA_TILE), iy = Math.floor((p.y + ay) / AREA_TILE), id = `a${ix}_${iy}`;
      if (!tiles.has(id)) tiles.set(id, { id, kind: 'area', ox: (ix + 0.5) * AREA_TILE, oy: (iy + 0.5) * AREA_TILE, oh: Math.round(p.h), x0: ix * AREA_TILE, y0: iy * AREA_TILE, size: AREA_TILE, radius: 370 });
    }
  }
  return [...out, ...tiles.values()];
}

/** Egy réteg egy darabhoz: ezt kapja meg minden generátor. */
export interface LayerInput { chunk: ChunkSpec; world: WorldContext; b: MeshBuilder; signs: SignAtlas }
export interface Layer { name: string; kind: ChunkSpec['kind']; /** a `b` builderbe épít, a darab origójához képest */ build(i: LayerInput): void }
