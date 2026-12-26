// Villa, menetgomb, 23 kontaktor, áramfüggő léptetés.
import type { Controls } from './contract.ts';

export type DriveMode = '0' | 'tolató' | 'soros' | 'párhuzamos' | 'sönt' | 'villamosfék';

export interface DriveState {
  notch: number;
  mode: DriveMode;
  stepTimer: number;
  dropTimer: number;
  reverse: boolean;
  villaMax: number;
}

export function createDrive(): DriveState {
  return { notch: 0, mode: '0', stepTimer: 0, dropTimer: 0, reverse: false, villaMax: 0 };
}

/** Villa index → legnagyobb fokozat és irány. 0 Hátra soros … 3=0, 4=X, 5 tolató, 6 soros, 7 párh, 8 sönt */
export function villaLimit(villa: number): { max: number; reverse: boolean; live: boolean } {
  if (villa <= 0) return { max: 12, reverse: true, live: true };
  if (villa === 1) return { max: 1, reverse: true, live: true };
  if (villa === 2 || villa === 3 || villa === 4) return { max: 0, reverse: villa === 2, live: false };
  if (villa === 5) return { max: 1, reverse: false, live: true };
  if (villa === 6) return { max: 12, reverse: false, live: true };
  if (villa === 7) return { max: 20, reverse: false, live: true };
  return { max: 23, reverse: false, live: true };
}

export function modeOf(notch: number, braking: boolean): DriveMode {
  if (braking) return 'villamosfék';
  if (notch <= 0) return '0';
  if (notch === 1) return 'tolató';
  if (notch <= 12) return 'soros';
  if (notch <= 20) return 'párhuzamos';
  return 'sönt';
}

export function canStart(c: Controls, doorsClosed: boolean, airOk: boolean): boolean {
  const v = villaLimit(c.get('villa'));
  if (!v.live) return false;
  if (!doorsClosed) return false;
  if (c.get('aramszedo') < 1 || c.get('foaramkor') < 1) return false;
  if (c.get('rogzitofek') !== 0) return false;
  if (c.get('villamosfek') !== 0) return false;
  const k = c.get('knorr');
  if (k !== 0 && k !== 1) return false;
  if (!airOk) return false;
  return true;
}

/**
 * menetgomb: 0 elengedve (visszaléptet 1–3 s), 1 középen tart / induláskor tolató,
 * 2 lenyomva felléptet a villa határáig, ha az áram a küszöb alá esett.
 */
export function stepDrive(d: DriveState, c: Controls, dt: number, motorA: number, speed: number, allowed: boolean, emit: (n: number) => void): void {
  const lim = villaLimit(c.get('villa'));
  d.reverse = lim.reverse;
  d.villaMax = lim.max;
  const btn = c.get('menetgomb');
  const Ihold = 210, Iup = 265;

  if (!allowed || !lim.live || c.get('villamosfek') > 0) {
    d.dropTimer += dt;
    const wait = 0.12;
    if (d.notch > 0 && d.dropTimer >= wait) {
      d.notch = 0; d.dropTimer = 0; emit(0);
    }
    d.mode = modeOf(d.notch, c.get('villamosfek') > 0);
    return;
  }

  if (d.notch > lim.max) {
    d.notch = lim.max; emit(d.notch);
  }

  if (btn === 0) {
    d.stepTimer = 0;
    d.dropTimer += dt;
    const wait = 1.15 + 0.08 * d.notch; // ~1–3 s a teljes visszaesés
    if (d.notch > 0 && d.dropTimer >= wait) {
      d.notch -= 1; d.dropTimer = 0; emit(d.notch);
    }
  } else if (btn === 1) {
    d.dropTimer = 0;
    d.stepTimer += dt;
    if (d.notch === 0 && speed < 20 / 3.6 && d.stepTimer > 0.25) {
      d.notch = 1; d.stepTimer = 0; emit(1);
    }
  } else {
    d.dropTimer = 0;
    d.stepTimer += dt;
    const delay = d.notch === 0 ? 0.18 : 0.32;
    if (d.notch < lim.max && d.stepTimer >= delay && (d.notch === 0 || motorA < Iup)) {
      d.notch += 1; d.stepTimer = 0; emit(d.notch);
    } else if (motorA > 460 && d.notch > 1 && d.stepTimer > 0.2) {
      d.notch -= 1; d.stepTimer = 0; emit(d.notch);
    }
    void Ihold;
  }
  d.mode = modeOf(d.notch, false);
}
