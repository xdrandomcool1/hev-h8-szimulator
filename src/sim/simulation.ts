// ALAPVÁLTOZAT: egyszerű mozgás és automata vezető. Gazdája a szimuláció-munkás. three-tól független.
import type { TrackNetwork } from '../core/track.ts';
import type { StationData, TrainPose } from '../core/types.ts';
import { KMH, clamp } from '../core/coords.ts';
import { Controls, type Indicators, type LampId, type SimEvent, type Simulation, type StartOptions } from './contract.ts';

export interface SimWorld { net: TrackNetwork; stations: StationData[]; timetable: unknown }
const LAMPS: LampId[] = ['ajto_nyitva_bal', 'ajto_nyitva_jobb', 'ajto_zarva', 'legfek', 'rogzitofek', 'villamosfek', 'tulaaram', 'nincs_feszultseg', 'kompresszor', 'perdules', 'fordulatszam', 'fenyszoro'];

export function createSimulation(w: SimWorld, o: StartOptions): Simulation {
  const path = w.net.path(o.dir), stops = path.data.stops, order = o.dir === 'out' ? 1 : -1;
  const events: SimEvent[] = [];
  const pose: TrainPose = { id: 'player', spec: { units: o.units, livery: o.livery, numbers: ['911', '912'] }, track: o.dir, s: Math.max(stops[o.station], 1), dir: 1, speed: 0, doorL: 0, doorR: 0, headlight: 1, tail: true, interiorLight: true, panto: 1, destination: o.dir === 'out' ? 'Gödöllő' : 'Örs vezér tere', brakeLamp: false, parkingBrake: false };
  const ind: Indicators = { speedKmh: 0, speedLimitKmh: 0, motorCurrent: 0, brakeCurrent: 0, lineVoltage: 1100, mainReservoir: 8, brakePipe: 5, brakeCylinder: 0, notch: 0, mode: '0', odometerM: 0, clock: '', lamps: Object.fromEntries(LAMPS.map((l) => [l, false])) as Record<LampId, boolean>, display: '', nextStop: '' };
  let next = o.station + order, dwell = 5, time = o.timeOfDay;
  const valid = (i: number) => i >= 0 && i < stops.length;
  return {
    controls: new Controls(), indicators: ind, player: pose, traffic: [], auto: o.auto,
    get time() { return time; }, set time(v) { time = v; },
    get nextStation() { return clamp(next, 0, stops.length - 1); },
    get distanceToStop() { return valid(next) ? stops[next] - pose.s : 0; },
    step(dt) {
      time += dt; ind.speedLimitKmh = path.speedAt(pose.s);
      if (this.auto) {
        if (dwell > 0) { dwell -= dt; pose.speed = 0; }
        else if (valid(next)) {
          const d = stops[next] - pose.s, look = Math.min(...[0, 40, 80, 120, 160].map((q) => Math.sqrt((path.speedAt(pose.s + q) * KMH) ** 2 + 2 * 0.7 * q)));
          const target = Math.min(look, Math.sqrt(Math.max(0, 2 * 0.7 * d)));
          pose.speed = clamp(target, pose.speed - 1.0 * dt, pose.speed + 0.5 * dt);
          if (d < 0.3) { pose.speed = 0; dwell = 20; events.push({ type: 'arrive', station: next }); next += order; if (!valid(next)) events.push({ type: 'finish' }); }
        } else pose.speed = 0;
      }
      pose.s = Math.min(path.length, pose.s + pose.speed * dt); ind.speedKmh = pose.speed / KMH; ind.odometerM += pose.speed * dt;
    },
    drainEvents: () => events.splice(0), crossing: () => ({ barrier: 0, warning: false }),
  };
}
