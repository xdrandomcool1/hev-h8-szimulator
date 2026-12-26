// Az adatfájlok betöltése a fő szálon (pálya, megállók, domborzat a kamerához és a szimulációhoz).
import { TrackNetwork } from '../core/track.ts';
import type { StationData, TrackFile } from '../core/types.ts';
import { Ground } from './ground.ts';

export interface MainData { net: TrackNetwork; stations: StationData[]; ground: Ground; base: string }
export async function loadMainData(base = new URL('data/', document.baseURI).href): Promise<MainData> {
  const j = (f: string) => fetch(base + f).then((r) => r.json());
  const [track, stations, meta, dem] = await Promise.all([j('track.json') as Promise<TrackFile>, j('stations.json') as Promise<StationData[]>, j('dem.json'), fetch(base + 'dem.bin').then((r) => r.arrayBuffer())]);
  const net = new TrackNetwork(track);
  return { net, stations, ground: new Ground(meta, new Uint16Array(dem), net), base };
}
