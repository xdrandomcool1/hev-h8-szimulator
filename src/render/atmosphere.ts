// Légkör és napállás, tisztán számítás (three nélkül): workerben és Node-tesztben is fut.
// Modell: egyszeres szórás sugárkövetéssel + izotróp többszörös szórás (Hillaire 2020 közelítése), Rayleigh, Mie, ózon.

export const LAT = 47.55, LON = 19.25, TZ = 'Europe/Budapest';
export type V3 = [number, number, number];
/** Budapesti fal óra (nap éjféltől másodperc) → UTC-epoch ms, nyári időszámítással. */
export function budapestEpoch(y: number, m: number, d: number, seconds: number): number {
  const guess = Date.UTC(y, m - 1, d) + seconds * 1000, p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }).formatToParts(guess - 3600e3).map((q) => [q.type, +q.value]));
  return guess - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - (guess - 3600e3));
}
/** NOAA-képlet. elevation: rad (fénytöréssel), azimuth: rad északtól kelet felé. */
export function sunPosition(epochMs: number, lat = LAT, lon = LON): { elevation: number; azimuth: number } {
  const R = Math.PI / 180, T = (epochMs / 86400000 + 2440587.5 - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360, M = 357.52911 + T * (35999.05029 - 0.0001537 * T), e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * R) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * R) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * R) * 0.000289, om = 125.04 - 1934.136 * T;
  const lam = L0 + C - 0.00569 - 0.00478 * Math.sin(om * R), eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * R);
  const dec = Math.asin(Math.sin(eps * R) * Math.sin(lam * R)), y = Math.tan((eps * R) / 2) ** 2;
  const eq = (4 / R) * (y * Math.sin(2 * L0 * R) - 2 * e * Math.sin(M * R) + 4 * e * y * Math.sin(M * R) * Math.cos(2 * L0 * R) - 0.5 * y * y * Math.sin(4 * L0 * R) - 1.25 * e * e * Math.sin(2 * M * R));
  const min = ((epochMs % 86400000) + 86400000) % 86400000 / 60000, ha = (((min + eq + 4 * lon) / 4 - 180 + 540) % 360 - 180) * R;
  const sinE = Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(ha); let el = Math.asin(sinE);
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat * R) - Math.tan(dec) * Math.cos(lat * R)) + Math.PI, d = el / R;
  if (d > -0.6) el += (1.02 / Math.tan((d + 10.3 / (d + 5.11)) * R) / 60) * R;
  return { elevation: el, azimuth: az };
}
/** égi irány → three-egységvektor (X kelet, Y fel, -Z észak) */
export const dirOf = (el: number, az: number): V3 => [Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)];

const RG = 6360e3, RT = 6460e3, RAY: V3 = [5.802e-6, 13.558e-6, 33.1e-6], OZ: V3 = [0.65e-6, 1.881e-6, 0.085e-6];
/** A Nap besugárzása a légkör tetején (játékegység). A fehér, merőlegesen megvilágított lap déli fénye így ~3,3. */
export const SUN_E: V3 = [4.7, 4.55, 4.35];
export interface SkyParams { /** nap magassága, rad */ sun: number; /** aeroszol szorzó: 1 = kristálytiszta, 4 = átlagos budapesti */ haze: number }
export interface SkyResult { /** égbolt sugársűrűsége, W×H×RGBA; u = Naphoz mért azimut 0..π, v: magasság (skyV) */ lut: Float32Array; w: number; h: number; /** napfény a talajon (merőleges felületre) */ sunE: V3; /** az égbolt vízszintes besugárzása */ skyE: V3; /** horizontszín illesztése: a + b·c + c2·c² + d·c^8 (c = cos azimut) */ horizon: V3[] }
export const SKY_W = 48, SKY_H = 72;
/** magasság → v: a horizont körül sűrűbb */
export const skyV = (el: number): number => { const t = el / (Math.PI / 2); return 0.5 + 0.5 * Math.sign(t) * Math.sqrt(Math.abs(t)); };
const skyEl = (v: number): number => { const t = v * 2 - 1; return Math.sign(t) * t * t * (Math.PI / 2); };

const HG = (c: number, g: number) => ((1 - g * g) / (4 * Math.PI)) / Math.pow(1 + g * g - 2 * g * c, 1.5);
const NT = 64, NMU = 128;
class Medium {
  readonly ms: number; readonly me: number; private od = new Float32Array(NT * NMU * 3); private multi = new Float32Array(16 * 32 * 3);
  constructor(haze: number) {
    this.ms = 3.996e-6 * haze; this.me = 4.44e-6 * haze;
    for (let j = 0; j < NT; j++) for (let i = 0; i < NMU; i++) { const h = (j / (NT - 1)) ** 2 * (RT - RG), mu = -0.25 + (1.25 * i) / (NMU - 1), r = RG + h, L = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RT * RT)), n = 48; let a = 0, b = 0, c = 0; for (let k = 0; k < n; k++) { const t0 = (k / n) ** 2 * L, t1 = ((k + 1) / n) ** 2 * L, t = (t0 + t1) / 2, hh = Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG, dt = t1 - t0; a += Math.exp(-hh / 8000) * dt; b += Math.exp(-hh / 1200) * dt; c += Math.max(0, 1 - Math.abs(hh - 25000) / 15000) * dt; } const q = (j * NMU + i) * 3; this.od[q] = a; this.od[q + 1] = b; this.od[q + 2] = c; }
    this.buildMulti();
  }
  /** áteresztés a h magasságból a mu irányba a légkör tetejéig; a Föld árnyékában 0 */
  trans(h: number, mu: number, out: V3): V3 {
    const r = RG + Math.max(0, h), hor = -Math.sqrt(Math.max(0, 1 - (RG / r) ** 2)); if (mu < hor - 0.008) { out[0] = out[1] = out[2] = 0; return out; }
    const fade = Math.min(1, (mu - hor + 0.008) / 0.012), y = Math.sqrt(Math.min(1, Math.max(0, h) / (RT - RG))) * (NT - 1), x = Math.max(0, Math.min(NMU - 1.001, ((mu + 0.25) / 1.25) * (NMU - 1))), i = Math.floor(x), j = Math.min(NT - 2, Math.floor(y)), u = x - i, v = y - j, d = this.od, k = (j * NMU + i) * 3, g = (o: number) => (d[k + o] * (1 - u) + d[k + 3 + o] * u) * (1 - v) + (d[k + NMU * 3 + o] * (1 - u) + d[k + NMU * 3 + 3 + o] * u) * v, a = g(0), b = g(1) * this.me, c = g(2);
    for (let q = 0; q < 3; q++) out[q] = Math.exp(-(RAY[q] * a + b + OZ[q] * c)) * fade; return out;
  }
  multiAt(h: number, mu: number, out: V3): V3 { const x = Math.max(0, Math.min(30.999, (mu * 0.5 + 0.5) * 31)), y = Math.max(0, Math.min(14.999, (h / (RT - RG)) * 15)), i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, m = this.multi, k = (j * 32 + i) * 3; for (let q = 0; q < 3; q++) out[q] = (m[k + q] * (1 - u) + m[k + 3 + q] * u) * (1 - v) + (m[k + 96 + q] * (1 - u) + m[k + 99 + q] * u) * v; return out; }
  /** Sugárkövetés h0 magasságból; el: nézési magasság, ca: cos(azimut a Naphoz). Kimenet: sugársűrűség 1-es napbesugárzásra. */
  march(h0: number, sinV: number, cosV: number, ca: number, sunS: number, sunC: number, steps: number, out: V3, isotropic = false, albedo = 0): V3 {
    const r0 = RG + h0, hit = r0 * r0 * (sinV * sinV - 1) + RG * RG, top = -r0 * sinV + Math.sqrt(Math.max(0, r0 * r0 * (sinV * sinV - 1) + RT * RT)), ground = sinV < 0 && hit > 0, L = ground ? -r0 * sinV - Math.sqrt(hit) : top;
    const cs = sinV * sunS + cosV * ca * sunC, pr = isotropic ? 1 / (4 * Math.PI) : (3 / (16 * Math.PI)) * (1 + cs * cs), pm = isotropic ? 1 / (4 * Math.PI) : HG(cs, 0.76); let t0 = 0; const T: V3 = [1, 1, 1], S: V3 = [0, 0, 0], M: V3 = [0, 0, 0]; out[0] = out[1] = out[2] = 0;
    for (let k = 0; k < steps; k++) {
      const t1 = ((k + 1) / steps) ** 2 * L, t = t0 + (t1 - t0) * 0.5, dt = t1 - t0, px = cosV * t, py = r0 + sinV * t, r = Math.hypot(px, py), h = r - RG, muS = (py * sunS + px * ca * sunC) / r; t0 = t1;
      const dr = Math.exp(-h / 8000), dm = Math.exp(-h / 1200), oz = Math.max(0, 1 - Math.abs(h - 25000) / 15000); this.trans(h, muS, S); if (!isotropic) this.multiAt(h, muS, M);
      for (let q = 0; q < 3; q++) { const sr = RAY[q] * dr, sm = this.ms * dm, ext = sr + this.me * dm + OZ[q] * oz, src = S[q] * (sr * pr + sm * pm) + M[q] * (sr + sm), at = Math.exp(-ext * dt); out[q] += T[q] * (ext > 1e-12 ? (src * (1 - at)) / ext : src * dt); T[q] *= at; }
    }
    if (ground && albedo) { const px = cosV * L, py = r0 + sinV * L, mu = (py * sunS + px * ca * sunC) / RG; this.trans(0, mu, S); for (let q = 0; q < 3; q++) out[q] += (T[q] * S[q] * Math.max(0, mu) * albedo) / Math.PI; }
    return out;
  }
  private buildMulti(): void { // másodrendű szórás + mértani sor
    const o: V3 = [0, 0, 0], N = 48;
    for (let j = 0; j < 16; j++) for (let i = 0; i < 32; i++) {
      const h = (j / 15) * (RT - RG) + 10, mu = (i / 31) * 2 - 1, sc = Math.sqrt(1 - mu * mu), a: V3 = [0, 0, 0]; let f = 0;
      for (let k = 0; k < N; k++) { const z = 1 - (2 * k + 1) / N, ph = k * 2.399963; this.march(h, z, Math.sqrt(1 - z * z), Math.cos(ph), mu, sc, 10, o, true, 0.25); for (let q = 0; q < 3; q++) a[q] += o[q] / N; f += (1 - Math.exp(-(RAY[1] + this.ms) * Math.exp(-h / 8000) * 16000 * (z > 0 ? 1 : 0.4))) / N; }
      for (let q = 0; q < 3; q++) this.multi[(j * 32 + i) * 3 + q] = (a[q] / (1 - Math.min(0.75, f * (q === 2 ? 1.5 : q === 0 ? 0.6 : 1)))) ;
    }
  }
}
let medium: Medium | null = null, mediumHaze = 0;
export function computeSky(p: SkyParams): SkyResult {
  if (!medium || mediumHaze !== p.haze) { medium = new Medium(p.haze); mediumHaze = p.haze; }
  const W = SKY_W, H = SKY_H, lut = new Float32Array(W * H * 4), sS = Math.sin(p.sun), sC = Math.cos(p.sun), o: V3 = [0, 0, 0], skyE: V3 = [0, 0, 0], h0 = 180;
  for (let y = 0; y < H; y++) { const el = skyEl((y + 0.5) / H), sv = Math.sin(el), cv = Math.cos(el); for (let x = 0; x < W; x++) { medium.march(h0, sv, cv, Math.cos((x / (W - 1)) * Math.PI), sS, sC, 26, o, false, 0.18); const k = (y * W + x) * 4; for (let q = 0; q < 3; q++) lut[k + q] = o[q] * SUN_E[q]; lut[k + 3] = 1; } }
  // vízszintes besugárzás
  const at = (el: number, ca: number, q: number) => { const v = Math.max(0, Math.min(H - 1, skyV(el) * H - 0.5)), u = (Math.acos(ca) / Math.PI) * (W - 1), j = Math.min(H - 2, Math.floor(v)), i = Math.min(W - 2, Math.floor(u)), a = u - i, b = v - j, g = (jj: number, ii: number) => lut[(jj * W + ii) * 4 + q]; return (g(j, i) * (1 - a) + g(j, i + 1) * a) * (1 - b) + (g(j + 1, i) * (1 - a) + g(j + 1, i + 1) * a) * b; };
  const ne = 16, na = 24; for (let j = 0; j < ne; j++) for (let i = 0; i < na; i++) { const s = (j + 0.5) / ne, el = Math.asin(Math.sqrt(s)); for (let q = 0; q < 3; q++) skyE[q] += (at(el, Math.cos(((i + 0.5) / na) * Math.PI), q) * Math.PI) / (ne * na); }
  const T = medium.trans(h0, sS, [0, 0, 0]), sunE: V3 = [T[0] * SUN_E[0], T[1] * SUN_E[1], T[2] * SUN_E[2]];
  // horizont: legkisebb négyzetek a {1, c, c², c⁸(c>0)} bázisra, 1,5° magasságban
  const B = (c: number) => [1, c, c * c, c > 0 ? c ** 8 : 0], horizon: V3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], n = 48;
  for (let q = 0; q < 3; q++) { const A = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]); for (let i = 0; i < n; i++) { const c = Math.cos(((i + 0.5) / n) * Math.PI), b = B(c), v = at(0.026, c, q); for (let r = 0; r < 4; r++) { for (let s = 0; s < 4; s++) A[r][s] += b[r] * b[s]; A[r][4] += b[r] * v; } } for (let r = 0; r < 4; r++) { let m = r; for (let k = r + 1; k < 4; k++) if (Math.abs(A[k][r]) > Math.abs(A[m][r])) m = k; [A[r], A[m]] = [A[m], A[r]]; for (let k = 0; k < 4; k++) if (k !== r) { const f = A[k][r] / A[r][r]; for (let s = r; s < 5; s++) A[k][s] -= f * A[r][s]; } } for (let r = 0; r < 4; r++) horizon[r][q] = A[r][4] / A[r][r]; }
  return { lut, w: W, h: H, sunE, skyE, horizon };
}
