// Knorr D2 + főlégtartály + légsűrítő. Nyomások barban. Időállandók C becslések.
import { clamp } from '../core/coords.ts';

export interface AirState {
  main: number;
  pipe: number;
  cyl: number;
  compressorOn: boolean;
}

export function createAir(): AirState {
  return { main: 8.0, pipe: 5.0, cyl: 0, compressorOn: false };
}

/** knorr: 0 gyorstöltő, 1 menet, 2 közép, 3–11 üzemi 1–9, 12 gyorsfék */
export function stepAir(a: AirState, dt: number, knorr: number, compressor: number, powered: boolean): void {
  const auto = compressor === 1, manual = compressor === 2;
  if (powered && (manual || (auto && a.main < 6.6))) a.compressorOn = true;
  if (!powered || compressor === 0 || (auto && a.main >= 8.05)) a.compressorOn = false;
  if (a.compressorOn) a.main = Math.min(8.2, a.main + 0.18 * dt);
  a.main = Math.max(0, a.main - 0.012 * dt);

  let pipeTarget = a.pipe, fill = 0.55, dump = 0.7;
  if (knorr === 0) { pipeTarget = 5.35; fill = 1.4; }
  else if (knorr === 1) { pipeTarget = 5.0; fill = 0.7; }
  else if (knorr === 2) { pipeTarget = a.pipe; fill = 0; dump = 0; }
  else if (knorr >= 3 && knorr <= 11) {
    const k = knorr - 2; // 1..9
    pipeTarget = 5.0 - k * 0.18;
    dump = 0.55 + k * 0.05;
  } else if (knorr >= 12) { pipeTarget = 0; dump = 2.4; }

  if (a.pipe < pipeTarget) a.pipe = Math.min(pipeTarget, a.pipe + fill * dt);
  else if (a.pipe > pipeTarget) a.pipe = Math.max(pipeTarget, a.pipe - dump * dt);
  a.pipe = clamp(a.pipe, 0, 5.5);

  const drop = Math.max(0, 5.0 - a.pipe);
  let cylTarget = knorr >= 12 ? 3.9 : clamp(drop * 2.15, 0, 3.8);
  if (knorr <= 1) cylTarget = 0;
  if (knorr === 2) cylTarget = a.cyl;
  const rate = cylTarget > a.cyl ? 1.6 : 1.3;
  if (a.cyl < cylTarget) a.cyl = Math.min(cylTarget, a.cyl + rate * dt);
  else a.cyl = Math.max(cylTarget, a.cyl - rate * dt);
  a.cyl = clamp(a.cyl, 0, 4.0);

  const used = (knorr >= 3 ? 0.04 : 0) + (a.cyl > 0.2 ? 0.02 : 0);
  a.main = Math.max(3.5, a.main - used * dt);
}

export function brakesReleased(knorr: number, electric: number, parking: number, cyl: number): boolean {
  return electric === 0 && parking === 0 && (knorr === 0 || knorr === 1) && cyl < 0.35;
}
