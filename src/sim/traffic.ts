// H8 (és H9 az Örs–Cinkota közös szakaszon) menetrendi szerelvények.
import type { TrackNetwork } from '../core/track.ts';
import type { StationData, TrackId, TrainPose } from '../core/types.ts';

export interface TripStop { name: string; arr: number; dep: number }
export interface Trip { id: string; route: string; to: string; dir: 0 | 1; stops: TripStop[] }

export function parseClock(t: string): number {
  const p = t.split(':').map(Number);
  return (p[0] || 0) * 3600 + (p[1] || 0) * 60 + (p[2] || 0);
}

export function parseTimetable(raw: unknown, day: 'weekday' | 'saturday' | 'sunday'): Trip[] {
  if (!raw || typeof raw !== 'object') return [];
  const bag = (raw as Record<string, unknown>)[day];
  const list = Array.isArray(bag) ? bag : bag && typeof bag === 'object' ? Object.values(bag as object) : [];
  const out: Trip[] = [];
  for (const row of list) {
    if (!row || typeof row !== 'object') continue;
    const r = row as { id?: string; route?: string; to?: string; dir?: number; stops?: [string, string, string][] };
    if (!r.stops?.length) continue;
    out.push({
      id: String(r.id ?? out.length),
      route: String(r.route ?? ''),
      to: String(r.to ?? ''),
      dir: r.dir === 1 ? 1 : 0,
      stops: r.stops.map((s) => ({ name: s[0], arr: parseClock(s[1]), dep: parseClock(s[2] ?? s[1]) })),
    });
  }
  return out;
}

function stationIndex(stations: StationData[], name: string): number {
  return stations.findIndex((s) => s.name === name);
}

function stopS(net: TrackNetwork, stations: StationData[], name: string, dir: 0 | 1): number | null {
  const i = stationIndex(stations, name);
  if (i < 0) return null;
  const track: TrackId = dir === 0 ? 'out' : 'in';
  return net.path(track).data.stops[i] ?? null;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

interface Prep { usable: TripStop[]; at: number[]; t0: number; t1: number }
const prepared = new WeakMap<Trip, Prep>();
/** A járat használható megállói és helyük a vágányon; járatonként egyszer számolva. */
function prep(net: TrackNetwork, stations: StationData[], trip: Trip): Prep {
  let p = prepared.get(trip); if (p) return p;
  const usable = trip.route === 'H8' || trip.route === 'H9' ? trip.stops.filter((s) => stationIndex(stations, s.name) >= 0) : [];
  p = { usable, at: usable.map((s) => stopS(net, stations, s.name, trip.dir) ?? 0), t0: usable[0]?.dep ?? Infinity, t1: usable[usable.length - 1]?.arr ?? -Infinity };
  prepared.set(trip, p); return p;
}

/** Egy járat póza `time` másodperckor. H9 csak H8-as megállóneveken jelenik meg (Örs–Cinkota). */
export function poseAt(net: TrackNetwork, stations: StationData[], trip: Trip, time: number, units: 1 | 2): TrainPose | null {
  const { usable, at, t0, t1 } = prep(net, stations, trip);
  if (time < t0 - 15 || time > t1 + 20 || usable.length < 2) return null;

  const track: TrackId = trip.dir === 0 ? 'out' : 'in';
  let s = at[0];
  let speed = 0, dwell = false;

  if (time <= usable[0].dep) {
    dwell = true;
  } else if (time >= usable[usable.length - 1].arr) {
    s = at[at.length - 1];
    dwell = true;
  } else {
    for (let i = 0; i < usable.length - 1; i++) {
      const a = usable[i], b = usable[i + 1];
      const sa = at[i], sb = at[i + 1];
      if (time >= a.arr && time <= Math.max(a.dep, a.arr + 8)) { s = sa; dwell = true; speed = 0; break; }
      if (time > a.dep && time < b.arr) {
        const u = (time - a.dep) / Math.max(1, b.arr - a.dep);
        const uu = u < 0.18 ? (u / 0.18) * (u / 0.18) * 0.18 : u > 0.82 ? 0.82 + (1 - ((1 - u) / 0.18) ** 2) * 0.18 : u;
        s = lerp(sa, sb, uu);
        const dist = Math.abs(sb - sa);
        speed = (u < 0.18 || u > 0.82 ? 0.65 : 1.12) * dist / Math.max(1, b.arr - a.dep);
        break;
      }
    }
  }

  return {
    id: `${trip.route}-${trip.id}`,
    spec: { units, livery: trip.route === 'H9' ? 'dark' : 'turquoise', numbers: [trip.route === 'H9' ? '1000' : '911'] },
    track, s, dir: 1, speed: dwell ? 0 : speed,
    doorL: 0, doorR: 0,
    headlight: 1, tail: true, interiorLight: true, panto: 1,
    destination: trip.to, brakeLamp: dwell, parkingBrake: false,
  };
}

export function activeTraffic(net: TrackNetwork, stations: StationData[], trips: Trip[], time: number, skipId: string | null): TrainPose[] {
  const out: TrainPose[] = [];
  for (const tr of trips) {
    if (skipId && `${tr.route}-${tr.id}` === skipId) continue;
    if (skipId && tr.id === skipId) continue;
    const p = poseAt(net, stations, tr, time, 1);
    if (p) out.push(p);
  }
  return out;
}

export function pickPlayerTrip(trips: Trip[], stations: StationData[], dir: TrackId, station: number, time: number): string | null {
  const name = stations[station]?.name;
  const wantDir = dir === 'out' ? 0 : 1;
  let best: { id: string; dt: number } | null = null;
  for (const tr of trips) {
    if (tr.route !== 'H8' || tr.dir !== wantDir) continue;
    const hit = tr.stops.find((s) => s.name === name);
    if (!hit) continue;
    const dt = Math.abs(hit.dep - time);
    if (!best || dt < best.dt) best = { id: tr.id, dt };
  }
  return best && best.dt < 25 * 60 ? best.id : null;
}

export function fillH8Names(_stations: StationData[]): void { /* a H9 szűrés név alapján megy */ }
