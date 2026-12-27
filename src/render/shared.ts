// Közös, élő uniformok a saját shaderekhez. Az objektumokat HIVATKOZÁSSAL kell a shader.uniforms-ba tenni, így képkockánként egyszer elég írni őket.
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType, Vector2, Vector3 } from 'three';

/** Az éjszaka és a nedvesség tárolója. Tömb, mert a three a beépített anyagok uniformjait fordításkor másolja: a szám elszakadna a játéktól
 *  (ami nappal fordult le, este is sötét maradna), a Float32Array viszont hivatkozásként megy tovább. */
export const LIT = new Float32Array(1), WET = new Float32Array(1);
export const HEV = {
  /** futó idő, s (szél, villogás) */
  hevTime: { value: 0 },
  /** 0 = nappal, 1 = éjszaka; a közvilágítás és az ablakfény ezzel szorzódik */
  hevNight: { get value(): number { return LIT[0]; }, set value(v: number) { LIT[0] = v; } },
  /** 0 = száraz, 1 = ázott felületek */
  hevWet: { get value(): number { return WET[0]; }, set value(v: number) { WET[0] = v; } },
  /** a rajzfelület mérete képpontban */
  hevRes: { value: new Vector2(1, 1) },
  /** világkoordináta-eltolás a lebegő origó miatt: világ = three-világpozíció + hevOrigin (mod 4096 m, csak zajhoz való) */
  hevOrigin: { value: new Vector3() },
  /** a Nap felé mutató egységvektor (three tengelyek) */
  hevSun: { value: new Vector3(0.4, 0.7, 0.5) },
  /** általános zajtextúra (256², csempézhető): R, G fBm, B lágy, A fehér zaj */
  hevNoise: { value: null as unknown as DataTexture },
  hevFogTint: { value: new Color(1, 1, 1) },
};

/** Csempézhető értékzaj-oktávok, determinisztikusan. */
export function noiseBytes(n = 256): Uint8Array {
  const out = new Uint8Array(n * n * 4), h = (x: number, y: number, s: number) => { let v = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); v = Math.imul(v ^ (v >>> 13), 1103515245); return ((v ^ (v >>> 16)) >>> 0) / 4294967295; };
  const val = (u: number, v: number, f: number, s: number) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), m = (k: number) => ((k % f) + f) % f; const t = h(m(i), m(j), s), r = h(m(i + 1), m(j), s), c = h(m(i), m(j + 1), s), d = h(m(i + 1), m(j + 1), s); return (t + (r - t) * p) * (1 - q) + (c + (d - c) * p) * q; };
  const fbm = (u: number, v: number, f: number, o: number, s: number) => { let a = 0, w = 0.5, t = 0; for (let k = 0; k < o; k++) { a += val(u, v, f << k, s + k) * w; t += w; w *= 0.55; } return a / t; };
  const ch = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, k = y * n + x; ch[0][k] = fbm(u, v, 4, 5, 11); ch[1][k] = fbm(u, v, 4, 5, 47); ch[2][k] = fbm(u, v, 3, 2, 83); out[k * 4 + 3] = h(x, y, 7) * 255; }
  // hisztogram széthúzása 0..1-re, hogy az erősség kiszámítható legyen
  ch.forEach((c, i) => { let lo = 9, hi = -9; for (const q of c) { lo = Math.min(lo, q); hi = Math.max(hi, q); } for (let k = 0; k < c.length; k++) out[k * 4 + i] = ((c[k] - lo) / (hi - lo)) * 255; });
  return out;
}
const t = new DataTexture(noiseBytes(256), 256, 256, RGBAFormat, UnsignedByteType);
t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.name = 'hevNoise';
HEV.hevNoise.value = t;
