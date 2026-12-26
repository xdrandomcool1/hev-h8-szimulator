// Automata vezető: csak Controls.set, a fizikát nem írja.
import type { TrackPath } from '../core/track.ts';
import type { StationData, TrackId } from '../core/types.ts';
import type { Controls } from './contract.ts';
import { platformSide } from './doors.ts';

export type AutoPhase = 'setup' | 'dwell' | 'close' | 'drive' | 'arrive' | 'done';

export interface AutoState {
  phase: AutoPhase;
  dwell: number;
  here: number;
  next: number;
  setupT: number;
}

export function createAuto(here: number, next: number): AutoState {
  return { phase: 'setup', dwell: 0, here, next, setupT: 0 };
}

export function lookLimit(path: TrackPath, s: number): number {
  let cap = Math.min(path.speedAt(s) - 1.6, 58.2);
  for (let q = 8; q <= 620; q += 8) {
    const lim = Math.min(path.speedAt(Math.min(path.length, s + q)) - 1.6, 58.2);
    const allow = Math.sqrt(Math.max(0, (lim / 3.6) ** 2 + 2 * 0.5 * q)) * 3.6;
    if (allow < cap) cap = allow;
  }
  return Math.max(8, cap);
}

function brakeTo(dist: number, a = 0.58): number {
  return Math.sqrt(Math.max(0, 2 * a * Math.max(0, dist))) * 3.6;
}

export function driveAuto(
  auto: AutoState,
  c: Controls,
  path: TrackPath,
  stations: StationData[],
  dir: TrackId,
  s: number,
  speed: number,
  doorL: number,
  doorR: number,
  dt: number,
  lastIndex: number,
  order: number,
): { arrived: number | null; departed: boolean; finished: boolean } {
  const vKmh = Math.abs(speed) * 3.6;
  const set = (id: Parameters<Controls['set']>[0], v: number) => c.set(id, v);
  const none = { arrived: null as number | null, departed: false, finished: false };

  const hold = () => { set('menetgomb', 0); set('villa', 3); set('villamosfek', 0); set('knorr', 8); set('rogzitofek', 0); };

  if (auto.phase === 'setup') {
    set('aramszedo', 1); set('foaramkor', 1); set('kompresszor', 1);
    set('fenyszoro', 1); set('zarofeny', 1); set('utasterfeny', 1);
    hold();
    auto.setupT += dt;
    if (auto.setupT > 1.0) { auto.phase = 'dwell'; auto.dwell = 12; }
    return none;
  }

  if (auto.phase === 'done') {
    hold(); set('rogzitofek', 1);
    const side = platformSide(stations[auto.here] ?? stations[0], dir);
    if (vKmh < 0.4) { if (side === 'left') set('ajto_bal', 1); else set('ajto_jobb', 1); }
    return { arrived: null, departed: false, finished: true };
  }

  const stopS = path.data.stops[auto.next] ?? s;
  const dist = stopS - s;
  const cap = lookLimit(path, s);

  const markArrive = () => {
    hold();
    const arrived = auto.next;
    auto.here = auto.next;
    if (auto.here === lastIndex) {
      auto.phase = 'done';
      return { arrived, departed: false, finished: true };
    }
    auto.next += order;
    auto.phase = 'dwell';
    auto.dwell = 28;
    return { arrived, departed: false, finished: false };
  };

  if (auto.phase === 'dwell') {
    hold();
    set('ajto_bal', 0); set('ajto_jobb', 0);
    const side = platformSide(stations[auto.here] ?? stations[0], dir);
    if (vKmh < 0.5) { if (side === 'left') set('ajto_bal', 1); else set('ajto_jobb', 1); }
    auto.dwell -= dt;
    if (auto.dwell <= 0) auto.phase = 'close';
    return none;
  }

  if (auto.phase === 'close') {
    set('ajto_bal', 0); set('ajto_jobb', 0); set('ajto_zar', 1);
    set('knorr', 1); set('villamosfek', 0); set('menetgomb', 0); set('villa', 3);
    auto.dwell -= dt;
    set('csengo', auto.dwell > -1.0 ? 1 : 0);
    if (doorL < 0.05 && doorR < 0.05 && auto.dwell < -2.2) {
      set('ajto_zar', 0); set('csengo', 0);
      auto.phase = 'drive';
      return { arrived: null, departed: true, finished: false };
    }
    return none;
  }

  set('ajto_zar', 0); set('rogzitofek', 0);
  const vStop = brakeTo(Math.max(0, dist - 1.4), 0.55);
  const vTarget = Math.min(cap, vStop);

  if (dist < 200) auto.phase = 'arrive';

  if (auto.phase === 'arrive' || dist < 200) {
    if (Math.abs(dist) <= 5 && vKmh < 0.7) return markArrive();

    if (dist < -1.5 && vKmh < 5) {
      set('villa', 1); set('knorr', 1); set('villamosfek', 0); set('menetgomb', 1);
      return none;
    }
    if (dist > 1.5 && (speed < -0.2 || vKmh < 3.5)) {
      set('villa', 5); set('knorr', 1); set('villamosfek', 0); set('menetgomb', 1);
      return none;
    }

    if (vKmh > vTarget + 0.8 || (dist < 14 && vKmh > 4)) {
      set('menetgomb', 0); set('villa', 3);
      if (vKmh > 35 || (dist < 40 && vKmh > 18)) { set('villamosfek', 4); set('knorr', 5); }
      else if (vKmh > 16) { set('villamosfek', 3); set('knorr', 4); }
      else if (vKmh > 6) { set('villamosfek', 2); set('knorr', 5); }
      else { set('villamosfek', 2); set('knorr', 6); }
      return none;
    }

    if (dist > 6 && vKmh < Math.min(vTarget, 14) - 1) {
      set('villa', 5); set('villamosfek', 0); set('knorr', 1); set('menetgomb', 1);
      return none;
    }
    set('menetgomb', 0); set('villamosfek', vKmh > cap ? 2 : 0); set('knorr', 1);
    return none;
  }

  const limNow = path.speedAt(s);
  if (vKmh > limNow - 0.4 || vKmh > vTarget + 0.6) {
    set('menetgomb', 0); set('villa', 3);
    if (vKmh > limNow + 0.8 || vKmh > vTarget + 3.5) { set('villamosfek', 4); set('knorr', 4); }
    else { set('villamosfek', 2); set('knorr', 2); }
  } else if (vKmh > vTarget - 1.5) {
    set('villamosfek', 0); set('knorr', 1); set('villa', 8); set('menetgomb', 1);
  } else {
    set('villamosfek', 0); set('knorr', 1); set('villa', 8); set('menetgomb', 2);
  }
  return none;
}
