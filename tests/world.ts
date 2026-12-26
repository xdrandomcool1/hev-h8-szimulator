// Tesztsegéd: a teljes világkörnyezet Node-ban.
import fs from 'node:fs';
import path from 'node:path';
import { WorldContext, type WorldData } from '../src/world/context.ts';
const D = path.resolve(import.meta.dirname, '../public/data'), R = path.resolve(import.meta.dirname, '../reference/data');
export const json = (f: string) => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
export const ref = (f: string) => JSON.parse(fs.readFileSync(path.join(R, f), 'utf8'));
let w: WorldContext | undefined;
export function world(): WorldContext {
  if (w) return w; const b = fs.readFileSync(path.join(D, 'dem.bin'));
  return (w = new WorldContext({ track: json('track.json'), demMeta: json('dem.json'), osm: json('osm.json'), stations: json('stations.json'), dem: new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) } as WorldData));
}
