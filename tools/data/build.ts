// Nyers referenciaadat (reference/data) → játékadat (public/data). Futtatás: npm run data
import fs from 'node:fs';
import path from 'node:path';
import { fromArrayBuffer } from 'geotiff';
import { toLocal, toLatLon } from './proj.ts';
import { buildTrack } from './track.ts';
import { buildCredits } from './credits.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const IN = path.join(ROOT, 'reference/data');
const OUT = path.join(ROOT, 'public/data');
fs.mkdirSync(OUT, { recursive: true });
const readJson = (f: string) => JSON.parse(fs.readFileSync(path.join(IN, f), 'utf8'));
const r2 = (v: number) => Math.round(v * 100) / 100;
const write = (f: string, data: string | Buffer) => {
  fs.writeFileSync(path.join(OUT, f), data);
  console.log(f.padEnd(18), (data.length / 1024).toFixed(0).padStart(7), 'KB');
};

// --- 1. Domborzat: 25 m-es helyi rács, uint16 cm ---------------------------------
const tif = fs.readFileSync(path.join(IN, 'dem_copernicus_glo30.tif'));
const img = await (await fromArrayBuffer(tif.buffer.slice(tif.byteOffset, tif.byteOffset + tif.byteLength) as ArrayBuffer)).getImage();
const [west, south, east, north] = img.getBoundingBox();
const W = img.getWidth(), H = img.getHeight();
const ras = (await img.readRasters({ interleave: true })) as unknown as Float32Array;
function demAt(lat: number, lon: number): number {
  const fx = Math.min(W - 1.001, Math.max(0, ((lon - west) / (east - west)) * W - 0.5));
  const fy = Math.min(H - 1.001, Math.max(0, ((north - lat) / (north - south)) * H - 0.5));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0;
  const a = ras[y0 * W + x0], b = ras[y0 * W + x0 + 1], c = ras[(y0 + 1) * W + x0], d = ras[(y0 + 1) * W + x0 + 1];
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
const step = 25, x0 = -2750, y0 = -3500, nx = 868, ny = 700;
const grid = new Uint16Array(nx * ny);
let lo = 1e9, hi = -1e9;
for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
  const [lat, lon] = toLatLon(x0 + i * step, y0 + j * step);
  const h = demAt(lat, lon);
  lo = Math.min(lo, h); hi = Math.max(hi, h);
  grid[j * nx + i] = Math.round(h * 100);
}
write('dem.bin', Buffer.from(grid.buffer));
write('dem.json', JSON.stringify({ x0, y0, step, nx, ny, unit: 'cm', source: 'Copernicus GLO-30 (felszínmodell: fák, házak benne vannak)' }));
console.log('  domborzat', lo.toFixed(1), '–', hi.toFixed(1), 'm; sarok', toLocal(north, west).map(r2), toLocal(south, east).map(r2));

// --- 2. OSM ------------------------------------------------------------------------
type LL = { lat: number; lon: number };
const osm = readJson('osm_corridor_300m.json');
const flat = (g: LL[]) => g.flatMap((p) => toLocal(p.lat, p.lon).map(r2));
const nodes: unknown[] = [], ways: unknown[] = [], areas: unknown[] = [];
function rings(members: { type: string; role: string; geometry?: LL[] }[], role: string): LL[][] {
  const segs = members.filter((m) => m.type === 'way' && m.geometry && (m.role || 'outer') === role).map((m) => m.geometry!.filter(Boolean).slice());
  const out: LL[][] = [];
  const eq = (a: LL, b: LL) => Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lon - b.lon) < 1e-7;
  while (segs.length) {
    let ring = segs.pop()!;
    for (let grown = true; grown && !eq(ring[0], ring[ring.length - 1]); ) {
      grown = false;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i], end = ring[ring.length - 1];
        if (eq(s[0], end)) ring = ring.concat(s.slice(1));
        else if (eq(s[s.length - 1], end)) ring = ring.concat(s.slice(0, -1).reverse());
        else continue;
        segs.splice(i, 1); grown = true; break;
      }
    }
    if (ring.length > 2) out.push(ring);
  }
  return out;
}
for (const e of osm.elements) {
  if (e.type === 'node') { if (e.tags) { const [x, y] = toLocal(e.lat, e.lon); nodes.push({ i: e.id, t: e.tags, x: r2(x), y: r2(y) }); } }
  else if (e.type === 'way') {
    if (!e.geometry || !e.tags) continue;
    const w: Record<string, unknown> = { i: e.id, t: e.tags, p: flat(e.geometry.filter(Boolean)) };
    if (e.tags.railway) w.n = e.nodes;
    ways.push(w);
  } else if (e.type === 'relation' && e.members && e.tags) {
    const o = rings(e.members, 'outer');
    if (o.length && (e.tags.type === 'multipolygon' || e.tags.building)) areas.push({ i: e.id, t: e.tags, o: o.map(flat), h: rings(e.members, 'inner').map(flat) });
  }
}
write('osm.json', JSON.stringify({ nodes, ways, areas }));
console.log('  osm', nodes.length, 'pont', ways.length, 'út', areas.length, 'terület');

// --- 3. Pálya (saját modul) --------------------------------------------------------
const track = buildTrack({ centerlines: readJson('track_centerlines.json'), stations: readJson('stations.json'), osm: { nodes, ways } as never, dem: (x, y) => demAt(...toLatLon(x, y)) });
write('track.json', JSON.stringify(track));

// --- 4. Megállók, menetrend --------------------------------------------------------
const byId = new Map((ways as { i: number; p: number[]; t: Record<string, string> }[]).map((w) => [w.i, w]));
const st = readJson('stations.json').stations.map((s: any) => {
  const ids = new Map<number, any>();
  for (const k of ['outbound', 'inbound']) for (const p of s[k].platforms) ids.set(p.osm_way, { ...(ids.get(p.osm_way) ?? {}), [k]: { side: p.side, edgeOffset: p.edge_offset_m, length: p.length_m }, shelter: p.shelter });
  return {
    index: s.index, name: s.name, minutes: s.minutes_from_ors,
    out: { s: s.outbound.s_m, x: s.outbound.x, y: s.outbound.y }, in: { s: s.inbound.s_m, x: s.inbound.x, y: s.inbound.y },
    platforms: [...ids].map(([id, p]) => ({ osm: id, ...p, poly: byId.get(id)?.p ?? null, tags: byId.get(id)?.t ?? null })),
  };
});
write('stations.json', JSON.stringify(st));
const tt = readJson('timetable_h8_h9.json');
write('timetable.json', JSON.stringify(Object.fromEntries(Object.entries(tt).map(([day, trips]) => [day, (trips as any[]).map((t) => ({ id: t.id, route: t.route, to: t.headsign, dir: +t.direction, stops: t.stops.map((q: any) => [q[0], q[2], q[3]]) }))]))));
console.log('credits.json', buildCredits(), 'fotó');
