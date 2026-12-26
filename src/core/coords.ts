import type { Vector3 } from 'three';

/** világ (x kelet, y észak, h magasság) → three (X, Y, Z) */
export const toThree = (v: Vector3, x: number, y: number, h: number): Vector3 => v.set(x, h, -y);
/** Irányszög (rad, kelettől balra pozitív) → three Y-forgatás úgy, hogy a helyi -Z az irányba nézzen. */
export const headingToRotY = (heading: number): number => heading - Math.PI / 2;
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const KMH = 1 / 3.6;
