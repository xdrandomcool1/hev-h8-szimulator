// MXA menetdinamika: tömeg, teljesítmény, ellenállás, tapadás. three nélkül.
import { MXA } from '../vehicle/dims.ts';

export const G = 9.81;
export const VMAX = MXA.vmaxKmh / 3.6;
/** Davis-tagok, C: könnyű motorvonat nagyságrendje, hogy 0–55 km/h-n ~0,62 m/s² jöjjön ki. */
const DAVIS_A = 1.35, DAVIS_B = 0.012, DAVIS_C = 0.00038;
/** Ívellenállás, C: Roeckl-szerű 650/(R−55) N/kN. */
const CURVE_K = 650;

export interface ConsistMass { mass: number; driven: number; powerW: number; motors: number; length: number }

export function consistMass(units: 1 | 2): ConsistMass {
  const n = units;
  return {
    mass: n * (2 * MXA.massM + MXA.massP),
    driven: n * 2 * MXA.massM,
    powerW: n * 2 * MXA.powerPerM,
    motors: n * 8,
    length: n * MXA.trainLength,
  };
}

export function resistN(mass: number, v: number, grade: number, curvature: number): number {
  const vkm = Math.abs(v) * 3.6;
  const davis = (DAVIS_A + DAVIS_B * vkm + DAVIS_C * vkm * vkm) * (mass / 1000);
  const g = mass * G * grade;
  const R = Math.abs(curvature) > 1e-5 ? 1 / Math.abs(curvature) : 1e6;
  const curve = R < 800 ? (CURVE_K / Math.max(40, R - 55)) * (mass / 1000) : 0;
  return davis + g + curve;
}

/** Tapadási tényező. C: száraz sín ~0,22; homok ~0,30. */
export function adhesionMu(sand: boolean, slipping: boolean): number {
  const base = sand ? 0.3 : 0.22;
  return slipping ? base * 0.72 : base;
}

/**
 * Vonóerő a kontaktorfokozatból. A 0,62 m/s² cél a modellből jön:
 * kisegység 91 t, induláskor ~58 kN kell, a 800 kW 55 km/h-n ~52 kN-t ad.
 */
export function tractForceN(c: ConsistMass, notch: number, v: number, voltage: number, reverse: boolean): number {
  if (notch <= 0 || voltage < 400) return 0;
  const cap = reverse ? 12 : 23;
  const n = Math.min(notch, cap);
  const vAbs = Math.abs(v);
  const group = n <= 1 ? 0.28 : n <= 12 ? 0.32 + 0.38 * ((n - 1) / 11) : n <= 20 ? 0.72 + 0.2 * ((n - 12) / 8) : 0.94 + 0.06 * ((n - 20) / 3);
  const fStart = c.mass * 0.7 * group;
  const pAvail = c.powerW * (voltage / 1100) * (n <= 1 ? 0.35 : 0.92);
  const fPow = pAvail / Math.max(vAbs, 1.2);
  let f = Math.min(fStart, fPow);
  if (n <= 1) {
    const vTol = 20 / 3.6;
    if (vAbs > vTol) f *= Math.max(0, 1 - (vAbs - vTol) / 2);
  }
  if (vAbs > VMAX) f = 0;
  else if (vAbs > VMAX - 1.2) f *= (VMAX - vAbs) / 1.2;
  return f;
}

/** Villamos fékkar index: 0, LE, 1, 2, 3, 4. EP a 3–4. állásban (index 4–5). */
export function electricBrakeForce(c: ConsistMass, lever: number, v: number, voltage: number): { force: number; current: number; epBar: number } {
  if (lever <= 0 || Math.abs(v) < 0.12 || voltage < 400) return { force: 0, current: 0, epBar: 0 };
  const vAbs = Math.abs(v);
  let a = 0, epBar = 0;
  if (lever === 1) {
    const lo = 55 / 3.6, hi = 60 / 3.6;
    if (vAbs >= hi) a = 0.55;
    else if (vAbs > lo) a = 0.22;
  } else {
    const step = lever - 1;
    a = [0, 0.38, 0.72, 1.05, 1.28][step] ?? 0;
  }
  if (lever >= 5) epBar = 3.6;
  else if (lever >= 4) epBar = 1.8;
  const fade = vAbs < 2 ? vAbs / 2 : 1;
  const force = c.mass * a * fade;
  const current = voltage > 0 ? Math.min(480, (force * Math.max(vAbs, 0.5)) / voltage) : 0;
  return { force, current, epBar };
}

export function airBrakeForce(c: ConsistMass, cylBar: number, epBar: number): number {
  const p = Math.max(cylBar, epBar * 0.85);
  return c.mass * 1.3 * Math.min(1.15, p / 3.8);
}

export function parkingForce(c: ConsistMass, on: boolean, v: number): number {
  if (!on) return 0;
  return c.mass * (Math.abs(v) < 0.2 ? 1.6 : 0.9);
}
