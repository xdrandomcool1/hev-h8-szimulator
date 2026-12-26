// A fényjelzők helye és iránya a pályamodellből, hogy a futó játék élő fényeket tehessen rájuk. Futtatás: node tools/data/signals.ts → public/data/signals.json
import fs from 'node:fs';
import { WorldContext, type WorldData } from '../../src/world/context.ts';
import { MeshBuilder } from '../../src/core/mesh.ts';
import { SignAtlas } from '../../src/core/signs.ts';
import { trackLayers } from '../../src/world/layers/track.ts';
import { signalLog } from '../../src/world/layers/track_signs.ts';

const D = new URL('../../public/data/', import.meta.url), j = (f: string) => JSON.parse(fs.readFileSync(new URL(f, D), 'utf8')), dem = fs.readFileSync(new URL('dem.bin', D));
const w = new WorldContext({ track: j('track.json'), demMeta: j('dem.json'), osm: j('osm.json'), stations: j('stations.json'), dem: new Uint16Array(dem.buffer.slice(dem.byteOffset, dem.byteOffset + dem.byteLength)) } as WorldData);
signalLog.on = true; for (const c of w.chunks) if (c.kind === 'line') for (const l of trackLayers) if (l.kind === 'line') l.build({ chunk: c, world: w, b: new MeshBuilder(), signs: new SignAtlas(2048) });
fs.writeFileSync(new URL('signals.json', D), JSON.stringify(signalLog.list)); console.log(signalLog.list.length, 'jelző'); for (const s of signalLog.list) console.log(s.ref, s.line, Math.round(s.s), s.dir);
