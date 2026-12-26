/// <reference lib="webworker" />
import { WorldContext, type WorldData } from './context.ts';
import { buildChunk } from './layers.ts';

let world: Promise<WorldContext>;
async function load(base: string): Promise<WorldContext> {
  const j = (f: string) => fetch(base + f).then((r) => r.json());
  const [track, demMeta, osm, stations, dem] = await Promise.all([j('track.json'), j('dem.json'), j('osm.json'), j('stations.json'), fetch(base + 'dem.bin').then((r) => r.arrayBuffer())]);
  return new WorldContext({ track, demMeta, osm, stations, dem: new Uint16Array(dem) } as WorldData);
}
self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (m.type === 'init') { world = load(m.base); await world; self.postMessage({ type: 'ready' }); return; }
  if (m.type === 'build') {
    const w = await world, spec = w.chunks.find((c) => c.id === m.id)!;
    const { out, ms, errors } = buildChunk(w, spec, m.only);
    const tr: Transferable[] = [];
    for (const p of out.meshes) { tr.push(p.position.buffer as ArrayBuffer, p.normal.buffer as ArrayBuffer, p.uv.buffer as ArrayBuffer, p.index.buffer as ArrayBuffer); if (p.color) tr.push(p.color.buffer as ArrayBuffer); }
    for (const p of out.instances) { tr.push(p.matrix.buffer as ArrayBuffer); if (p.color) tr.push(p.color.buffer as ArrayBuffer); }
    if (out.atlas) tr.push(out.atlas);
    self.postMessage({ type: 'chunk', id: m.id, out, ms, errors }, tr);
  }
};
