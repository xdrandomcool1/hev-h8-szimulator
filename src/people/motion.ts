// Átvéve a saját metrós játékból (Desktop/jatek, src/sim/motion.ts): járás, ülés, kapaszkodás, testhelyzetek.
/**
 * Az utasok mozgása megjelenítés nélkül: testenként egy kis csontváz ízületei.
 *
 * A lábat nem szögek, hanem a talp helye vezeti: támaszkodás közben a talp a földhöz képest áll, a csípő és a térd ebből
 * számolódik (kétcsontos inverz kinematika). A törzs, a fej és a karok rugóval követik a céljukat, ezért két mozdulat között
 * nincs ugrás. A kimenet testenként `POSE` szám, ezt olvassa a csúcsshader (trainMaterial.ts, PEOPLE ág).
 *
 * Tengelyek: x balra, y fel, z előre; a modellek egységesen 1,75 m magasak, a termet a példány méretezése.
 */
export const POSE = 32;
/** Az ízületek helye az 1,75 m-es testben (m). A shader ugyanezeket használja. */
export const RIG = { hipX: 0.095, hipY: 0.93, kneeY: 0.50, ankleY: 0.09, ankleZ: -0.02, pelvisY: 0.97, chestY: 1.02, neckY: 1.52, shoulderX: 0.178, shoulderY: 1.4135, shoulderZ: 0.01, elbowX: 0.2232, elbowY: 1.1375, handX: 0.262, handY: 0.815 } as const;
const L1 = RIG.hipY - RIG.kneeY, L2 = Math.hypot(RIG.kneeY - RIG.ankleY, RIG.ankleZ), REST = Math.atan2(RIG.ankleZ, RIG.kneeY - RIG.ankleY), REACH = (L1 + L2) * 0.9985;

/** Mit csinál éppen a karjaival és a törzsével. */
export const ACT = { auto: 0, phone: 1, talk: 2, listen: 3, holdR: 4, holdL: 5, waveBoth: 6, wave: 7, bend: 8, push: 9, crossed: 10, pockets: 11, watch: 12, scratch: 13, strap: 14, bagFront: 15, call: 16, lap: 17, read: 18, stretch: 19, hang: 20, point: 21, coffee: 22, doze: 23, desk: 24 } as const;
export type Act = (typeof ACT)[keyof typeof ACT];

/** Egy kar: előreemelés, oldalra emelés, befelé fordítás a felkar tengelye körül, könyökhajlítás (rad). */
type Arm = readonly [number, number, number, number];
interface Shape { l: Arm; r: Arm; /** A törzs előredőlése. */ lean?: number; /** Fejbólintás. */ nod?: number; tilt?: number }
const HANG: Arm = [0.05, -0.05, 0.25, 0.24];
/** A testhelyzetek; a kéz helyére számolt szögek (test/motion.test.ts ellenőrzi, hova ér a kéz). */
export const SHAPES: Readonly<Record<number, Shape>> = {
  [ACT.hang]: { l: HANG, r: HANG },
  [ACT.phone]: { l: HANG, r: [0.21, -0.08, 0.49, 1.51], nod: 0.40, lean: 0.03 },
  [ACT.call]: { l: HANG, r: [1.45, 0.37, 0.46, 2.36], tilt: -0.10 },
  [ACT.holdR]: { l: HANG, r: [2.23, 0.18, -0.07, 0.80] },
  [ACT.holdL]: { l: [2.23, 0.18, -0.07, 0.80], r: HANG },
  [ACT.waveBoth]: { l: [2.62, 0.30, 0, 0.35], r: [2.62, 0.30, 0, 0.35] },
  [ACT.wave]: { l: HANG, r: [2.55, 0.28, 0, 0.45] },
  [ACT.bend]: { l: [0.95, 0.02, 0.1, 0.25], r: [1.05, 0.02, 0.1, 0.20], lean: 0.95, nod: -0.25 },
  [ACT.push]: { l: [0.72, 0.02, 0.1, 0.72], r: [0.72, 0.02, 0.1, 0.72], lean: 0.10 },
  [ACT.crossed]: { l: [0.37, -0.09, 1.32, 1.40], r: [0.46, -0.12, 1.50, 1.23], lean: -0.03 },
  [ACT.pockets]: { l: [-0.45, -0.03, 0.10, 1.21], r: [-0.45, -0.03, 0.10, 1.21], lean: 0.02 },
  [ACT.watch]: { l: [0.61, 0.09, 1.08, 1.40], r: HANG, nod: 0.38 },
  [ACT.scratch]: { l: HANG, r: [1.77, 0.63, -0.02, 2.00], nod: 0.10, tilt: 0.07 },
  [ACT.strap]: { l: HANG, r: [-0.21, 0.11, 0.75, 2.23] },
  [ACT.bagFront]: { l: [0.30, -0.12, 1.20, 0.41], r: [0.30, -0.12, 1.20, 0.41] },
  [ACT.lap]: { l: [0.29, -0.06, 0.60, 0.76], r: [0.29, -0.06, 0.60, 0.76] },
  [ACT.read]: { l: [0.33, -0.02, 0.72, 1.13], r: [0.33, -0.02, 0.72, 1.13], nod: 0.42, lean: 0.05 },
  [ACT.stretch]: { l: [-0.35, 0.12, -0.2, 0.55], r: [-0.35, 0.12, -0.2, 0.55], lean: -0.14, nod: -0.14 },
  [ACT.point]: { l: HANG, r: [1.36, 0.16, 0.05, 0.16] },
  [ACT.coffee]: { l: HANG, r: [0.17, 0.01, 0.60, 1.43] },
  [ACT.doze]: { l: [0.05, -0.06, 0.78, 0.96], r: [0.05, -0.06, 0.78, 0.96], nod: 0.52, lean: 0.07, tilt: 0.12 },
  [ACT.desk]: { l: [0.42, 0, 0.42, 1.18], r: [0.42, 0, 0.42, 1.18], lean: 0.06, nod: 0.10 },
  [ACT.talk]: { l: [0.18, 0.02, 0.35, 0.95], r: [0.22, 0.04, 0.35, 1.10] },
  [ACT.listen]: { l: HANG, r: HANG, nod: 0.05 },
};

/** Mit tud a hívó a testről ebben a lépésben. */
export interface Drive {
  /** Sebesség az orr irányában (m/s; hátrafelé negatív). */ speed: number; /** Fordulás (rad/s). */ turn: number;
  act: Act; /** 0 áll … 1 ül. */ sit: number; /** Ülve a medence ennyivel a talppont mögött van (m); 0: a talppont a szék közepe. */ back: number; /** A földön ül. */ floor: boolean;
  /** Ide néz (rad, balra +), vagy NaN: magától nézelődik. */ look: number; nod: number;
  /** Bal kezében táska: az a kar alig leng. */ bag: boolean; /** Van-e hátizsákja (a pántot fogja). */ pack: boolean;
}
export const drive = (): Drive => ({ speed: 0, turn: 0, act: ACT.auto, sit: 0, back: 0, floor: false, look: NaN, nod: 0, bag: false, pack: false });

const TAU = Math.PI * 2, clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x), sm = (a: number, b: number, x: number): number => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Egy teljes lépéspár hossza (m) a sebességből; mért emberi járásadatokhoz illesztve. ESTIMATE */
export const stride = (v: number): number => (v < 2 ? 0.30 + 0.77 * v : 1.84 + 0.42 * (v - 2));

/** A lépésciklus egy pillanata: a boka helye a talpponthoz képest és a talp dőlése (lábujj le: +). */
export interface Foot { z: number; y: number; pitch: number }
const HEEL = 0.055, BALL = -0.12; // a boka a sarokhoz és a lábujjpárnához képest (m, előre +)
/** `t`: 0 a sarokfogás; `C`: a test útja egy ciklus alatt (m); `k`: a mozdulat nagysága (0…1); `run`: 0 séta … 1 futás. */
export function footAt(t: number, C: number, k: number, run: number, o: Foot): Foot {
  const D = mix(0.62, 0.32, run), mid = mix(0.25, 0.17, run), stand = (x: number): void => { // támaszfázis: sarok, teljes talp, lábujj
    const heel = -0.28 * k * (1 - run * 0.7) * (1 - sm(0, 0.09, x)), a = mix(0.30, 0.14, run), toe = 0.92 * k * Math.pow(clamp((x - a) / (D - a), 0, 1), 1.7), f = heel + toe, dz = f < 0 ? HEEL : BALL, c = Math.cos(f), s = Math.sin(f);
    o.pitch = f; o.y = RIG.ankleY * c - dz * s; o.z = C * (mid - x) - dz + (RIG.ankleY * s + dz * c);
  };
  if (t <= D) { stand(t); return o; }
  stand(D); const z0 = o.z, y0 = o.y, f0 = o.pitch; stand(0); const z1 = o.z, y1 = o.y, f1 = o.pitch, s = (t - D) / (1 - D), s2 = s * s, s3 = s2 * s, v1 = -C * (1 - D); // lendítés: Hermite-ív, a végén már hátrafelé indul
  o.z = (2 * s3 - 3 * s2 + 1) * z0 + (-2 * s3 + 3 * s2) * z1 + (s3 - s2) * v1; o.y = mix(y0, y1, sm(0, 1, s)) + k * mix(0.045, 0.26, run) * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 1.3); o.pitch = mix(f0, f1, sm(0, 0.78, s)); return o;
}

/** A rugóval követett ízületek sorrendje az állapotban. */
const J = { cYaw: 0, cPitch: 1, cRoll: 2, hYaw: 3, hPitch: 4, hRoll: 5, lP: 6, lR: 7, lT: 8, lE: 9, rP: 10, rR: 11, rT: 12, rE: 13, shift: 14, turnL: 15, turnR: 16, fwdL: 17, fwdR: 18 } as const, JN = 19;
const STIFF = new Float32Array(JN).fill(9); for (const k of [J.lP, J.lE, J.rP, J.rE]) STIFF[k] = 11; for (const k of [J.shift, J.turnL, J.turnR, J.fwdL, J.fwdR]) STIFF[k] = 4.2;
const fA: Foot = { z: 0, y: 0, pitch: 0 }, fB: Foot = { z: 0, y: 0, pitch: 0 }, goal = new Float32Array(JN);

/** Egy ember mozgásállapota. Két hely között (peron és utastér) maga az objektum költözik, így a mozdulat nem szakad meg. */
export class Body {
  private readonly x = new Float32Array(JN); private readonly v = new Float32Array(JN); private fresh = true; private n: number;
  /** Lépésfázis (0…1), a járás súlya, simított sebesség. */ phase = 0; private w = 0; private vel = 0; private accel = 0; private run = 0;
  /** Magától választott elfoglaltság és tekintet: meddig tart. */ private idle: Act = ACT.hang; private until = 0; private fidget: Act = ACT.hang; private fidgetFor = 0; private lookAt = 0; private nodAt = 0; private lookFor = 0; private side = 1; private sideFor = 0; private t = 0;
  /** Alkat: karlendítés, hajlottság, csípőmozgás, lépéshossz, lábfej kifordítása, tempó. */ readonly arm: number; readonly hunch: number; readonly hips: number; readonly step_: number; readonly out: number; readonly tempo: number;
  /** A test pillanatnyi póza. */ readonly pose = new Float32Array(POSE);
  constructor(seed: number) { this.n = Math.floor(Math.abs(seed) * 7919 + 17) % 2147483646 + 1; const r = (): number => this.r(); r(); r(); this.arm = 0.6 + 0.75 * r(); this.hunch = 0.10 * r() * r(); this.hips = 0.55 + 0.9 * r(); this.step_ = 0.93 + 0.14 * r(); this.out = 0.08 + 0.16 * r(); this.tempo = 0.75 + 0.6 * r(); this.phase = r(); this.t = r() * 40; }
  private r(): number { this.n = (this.n * 48271) % 2147483647; return this.n / 2147483647; }
  /** Új helyen, előzmény nélkül: a következő lépés rögtön a célhelyzetbe állítja. */
  snap(): void { this.fresh = true; }
  get walking(): number { return this.w; }

  /** Mit csinál a karjaival, ha senki sem mondta meg: hosszabb testtartások, közben rövid mozdulatok. */
  private choose(d: Drive, dt: number): Act {
    this.until -= dt; if (this.until < 0) { this.until = 9 + this.r() * 24; const k = this.r(); this.idle = d.sit > 0.5 ? (k < 0.62 ? ACT.lap : k < 0.80 ? ACT.crossed : k < 0.93 ? ACT.bagFront : ACT.doze) : d.bag ? (k < 0.7 ? ACT.hang : k < 0.85 ? ACT.bagFront : ACT.pockets) : k < 0.40 ? ACT.hang : k < 0.62 ? ACT.pockets : k < 0.76 ? ACT.crossed : k < 0.88 ? (d.pack ? ACT.strap : ACT.hang) : ACT.bagFront; }
    if (this.fidgetFor > 0) { this.fidgetFor -= dt; return this.fidget; }
    if (d.sit < 0.01 && this.w < 0.05 && this.r() < dt * 0.035 * this.tempo) { const k = this.r(); this.fidget = k < 0.38 ? ACT.watch : k < 0.72 ? ACT.scratch : ACT.stretch; this.fidgetFor = 1.5 + this.r() * 1.3; }
    return this.idle;
  }
  /** Nézelődés: a fej gyorsan odafordul, aztán megáll, nem inog folyamatosan. */
  private glance(dt: number, busy: boolean): void {
    this.lookFor -= dt; if (this.lookFor > 0) return; this.lookFor = (busy ? 2.5 : 1.1) + this.r() * (busy ? 7 : 4.2); const k = this.r(); this.lookAt = k < 0.45 ? (this.r() - 0.5) * 0.3 : (this.r() - 0.5) * (busy ? 0.5 : 1.7); this.nodAt = (this.r() - 0.35) * 0.16;
  }

  /** Egy lépés; a póz a `pose` tömbbe kerül. `dt` 0: áll az idő, a póz marad. */
  step(d: Drive, dt: number): Float32Array {
    const fresh = this.fresh; if (dt <= 0 && !fresh) return this.pose; dt = Math.min(dt, 0.1); this.fresh = false; this.t += dt; const g = goal;
    // --- járás: a fázis a megtett úttal halad; helyben forduláskor apró lépések
    const v0 = this.vel; if (fresh) { this.vel = d.speed; this.w = 0; this.accel = 0; } else this.vel += (d.speed - this.vel) * Math.min(1, dt * 14); if (dt > 0) this.accel += ((this.vel - v0) / dt - this.accel) * Math.min(1, dt * 6);
    const sp = this.vel, seat = d.floor ? 1 : clamp(d.sit, 0, 1), pivot = seat > 0.02 ? 0 : Math.min(0.55, Math.max(0, Math.abs(d.turn) - 0.35) * 0.22), eff = Math.max(Math.abs(sp), pivot), T = stride(Math.max(eff, 0.12)) * this.step_ / Math.max(eff, 0.12), want = seat > 0.02 ? 0 : sm(0.04, 0.22, eff); this.w += (want - this.w) * (fresh ? 1 : Math.min(1, dt * (want > this.w ? 11 : 7))); this.run += (sm(2.05, 2.7, eff) - this.run) * (fresh ? 1 : Math.min(1, dt * 7));
    const w = this.w, run = this.run; if (w > 0.01) this.phase = (this.phase + dt / T) % 1; const C = sp * T, k = clamp((stride(eff) * this.step_) / 1.32, 0.30, 1), tL = this.phase, tR = (tL + 0.5) % 1, c1 = Math.cos(TAU * tL), still = 1 - w;
    // --- mit csinál a két kar, a törzs és a fej
    const act = d.act === ACT.auto ? this.choose(d, dt) : d.act, S = SHAPES[act] ?? SHAPES[ACT.hang], loose = act === ACT.hang || act === ACT.listen, walkArm = (d.act === ACT.auto || loose) && w > 0.15, base = walkArm && !(act === ACT.strap || (act === ACT.pockets && eff < 1.25)) ? SHAPES[ACT.hang] : S, free = base === S && !loose ? 0 : 1;
    const A = mix(0.36, 0.62, run) * k * this.arm * w, bagK = d.bag ? 0.25 : 1; g.set(base.l, J.lP); g.set(base.r, J.rP);
    const lf = free || base.l === HANG ? 1 : 0, rf = free || base.r === HANG ? 1 : 0, fl = -c1, fr = c1; // a bal kar a jobb lábbal lendül
    g[J.lP] += lf * bagK * A * (fl + 0.12); g[J.rP] += rf * A * (fr + 0.12); g[J.lE] += lf * w * (bagK * (0.10 + 0.24 * k * Math.max(0, fl)) + run * 1.25); g[J.rE] += rf * w * (0.10 + 0.24 * k * Math.max(0, fr) + run * 1.25); g[J.lT] += lf * run * 0.25; g[J.rT] += rf * run * 0.25;
    this.glance(dt, w > 0.3 || act === ACT.phone || act === ACT.read); let look = Number.isNaN(d.look) ? this.lookAt * (act === ACT.phone || act === ACT.read || act === ACT.doze ? 0.12 : act === ACT.watch ? 0.1 : 1) : d.look, nod = (S.nod ?? 0) * (walkArm && free ? 0 : 1) + d.nod + (Number.isNaN(d.look) ? this.nodAt : 0); look = clamp(look, -1.75, 1.75);
    const body = Math.abs(look) > 0.45 ? (look - Math.sign(look) * 0.45) * 0.42 : 0; g[J.cYaw] = body; g[J.hYaw] = clamp(look - body, -1.15, 1.15); g[J.cPitch] = (S.lean ?? 0) * (walkArm && free ? 0 : 1) + this.hunch + run * 0.16 + w * 0.035 * k + clamp(this.accel * 0.035, -0.10, 0.12) + (seat > 0.98 ? -0.07 : 0.62 * Math.sin(Math.PI * seat) * (seat > 0.02 ? 1 : 0)); g[J.cRoll] = 0; g[J.hPitch] = nod - this.hunch * 0.8 - g[J.cPitch] * (act === ACT.bend ? 0 : 0.55); g[J.hRoll] = S.tilt ?? 0;
    if (act === ACT.talk) { const q = this.t * this.tempo * 1.5, a = Math.sin(q * 1.9) * 0.6 + Math.sin(q * 3.1 + 1.3) * 0.4, b = Math.sin(q * 1.3 + 2) * 0.6 + Math.sin(q * 2.7) * 0.4, on = sm(-0.35, 0.35, Math.sin(q * 0.43 + this.hips * 5)); g[J.rP] += 0.26 * a * on; g[J.rE] = mix(0.35, g[J.rE] + 0.36 * b, on); g[J.rT] -= 0.35 * b * on; g[J.lP] += 0.18 * b * (1 - on * 0.6); g[J.lE] = mix(0.32, g[J.lE] + 0.30 * a, 0.35 + 0.4 * (1 - on)); g[J.hPitch] += 0.06 * Math.sin(q * 2.3); g[J.hRoll] += 0.05 * Math.sin(q * 0.9); }
    else if (act === ACT.listen) { const q = this.t * 0.8 * this.tempo; g[J.hPitch] += 0.11 * Math.max(0, Math.sin(q * 5.2)) * sm(0.4, 0.8, Math.sin(q * 0.7 + this.hips * 9)); g[J.hRoll] += 0.05 * Math.sin(q * 0.5); }
    else if (act === ACT.waveBoth || act === ACT.wave) { const q = Math.sin(this.t * 8.2) * 0.34; g[J.rR] += q; if (act === ACT.waveBoth) g[J.lR] += q; }
    else if (act === ACT.push) { g[J.rP] += 0.05 * Math.sin(this.t * 4.6); g[J.lP] += 0.05 * Math.sin(this.t * 4.6 + 1); }
    else if (act === ACT.desk) { const on = sm(-0.3, 0.2, Math.sin(this.t * 0.7 + this.arm * 9)); g[J.rE] += 0.05 * on * Math.sin(this.t * 13); g[J.lE] += 0.05 * on * Math.sin(this.t * 11 + 2); }
    else if (act === ACT.scratch) g[J.rE] += 0.07 * Math.sin(this.t * 15);
    else if (act === ACT.coffee) { const sip = sm(0.93, 0.99, Math.sin(this.t * 0.55 * this.tempo + this.hips * 7)); g[J.rP] = mix(g[J.rP], 0.62, sip); g[J.rE] = mix(g[J.rE], 2.28, sip); g[J.hPitch] -= 0.16 * sip; }
    else if (act === ACT.holdR || act === ACT.holdL) { const q = 0.03 * Math.sin(this.t * 1.7 + this.hips * 8); g[act === ACT.holdR ? J.rR : J.lR] += q; }
    // --- súlyáthelyezés állva: az egyik lábon nyugszik, a másik térde hajlik, a talpa kifordul
    this.sideFor -= dt * (still > 0.5 ? 1 : 0); if (this.sideFor < 0) { this.sideFor = (4 + this.r() * 13) / this.tempo; this.side = this.r() < 0.22 ? 0 : this.side > 0 ? -1 : 1; } const sh = this.side * still * (seat > 0.02 ? 0 : 1); g[J.shift] = sh;
    g[J.turnL] = this.out + (sh < 0 ? 0.22 : 0) - w * 0.10; g[J.turnR] = this.out + (sh > 0 ? 0.22 : 0) - w * 0.10; g[J.fwdL] = sh < 0 ? 0.07 : 0; g[J.fwdR] = sh > 0 ? 0.07 : 0;
    // --- rugók: kritikusan csillapított követés
    const x = this.x, vv = this.v; for (let i = 0; i < JN; i++) { if (fresh) { x[i] = g[i]; vv[i] = 0; continue; } const o = STIFF[i] * (i >= J.lP && i <= J.rE ? 1 + run * 0.6 + w * 0.35 : 1), e = Math.exp(-o * dt), q = x[i] - g[i], b = vv[i] + o * q; x[i] = g[i] + (q + b * dt) * e; vv[i] = (vv[i] - o * b * dt) * e; }
    // --- medence: hullámzás, oldalirányú lengés, elfordulás a lépéssel
    const lift = Math.cos(2 * TAU * (tL - 0.06)), sway = Math.cos(TAU * (tL - 0.30)), s_ = x[J.shift], breath = Math.sin(this.t * 1.5 * this.tempo), drift = (Math.sin(this.t * 0.71 + this.hips * 9) * 0.6 + Math.sin(this.t * 1.13 + this.arm * 11) * 0.4) * still;
    let px = w * 0.022 * sway * (1 - run) + 0.038 * s_ + 0.004 * drift, pz = 0.006 * drift * (seat > 0.02 ? 0 : 1); const pYaw = -w * 0.085 * k * c1 * this.hips, pRoll = 0.062 * s_ + w * 0.045 * this.hips * k * Math.cos(TAU * (tL - 0.24)); let pPitch = w * 0.03 + run * 0.05;
    let hy = RIG.hipY - 0.006 - w * (0.014 + (1 - run) * 0.036 * k * k * (0.5 + 0.5 * lift) + run * (0.055 + 0.032 * Math.cos(2 * TAU * (tL - 0.15)))) - 0.012 * Math.abs(s_);
    // --- ülés: a csípő hátra és le, a talp marad
    const e = sm(0, 1, seat), seatY = d.floor ? 0.155 : 0.595, bz = d.floor ? 0 : -d.back; if (seat > 0) { hy = mix(hy, seatY, e); pz += bz * e; pPitch = mix(pPitch, d.floor ? -0.12 : -0.10, e); px *= 1 - e; }
    // --- a két talp
    footAt(tL, C, k, run, fA); footAt(tR, C, k, run, fB); const rest = RIG.ankleZ; for (const [F, i] of [[fA, J.fwdL], [fB, J.fwdR]] as const) { const zs = seat > 0 ? mix(rest + x[i], bz + (d.floor ? 0.74 : 0.42) + (i === J.fwdL ? 0.05 : -0.04) * (this.arm - 0.9), e) : rest + x[i]; F.z = mix(zs, F.z, w); F.y = mix(RIG.ankleY, F.y, w); F.pitch = mix(d.floor ? -0.9 * e : 0, F.pitch, w); }
    if (d.floor) { fA.y = mix(fA.y, 0.10, e); fB.y = mix(fB.y, 0.10, e); }
    const rl = Math.sin(pRoll) * RIG.hipX, kick = Math.sin(pYaw) * RIG.hipX; for (const [F, sg] of [[fA, 1], [fB, -1]] as const) { const dz = F.z - pz + sg * kick; hy = Math.min(hy, F.y + Math.sqrt(Math.max(0.01, REACH * REACH - dz * dz)) - sg * rl); }
    const P = this.pose; P[0] = px; P[1] = hy - RIG.hipY; P[2] = pz; P[3] = pYaw; P[4] = pPitch; P[5] = pRoll;
    P[6] = x[J.cYaw] - pYaw * 1.9; P[7] = x[J.cPitch] - pPitch + 0.008 * breath; P[8] = x[J.cRoll] - pRoll * 1.35 + 0.010 * drift; P[9] = x[J.hYaw] - (P[6] - x[J.cYaw]) - pYaw; P[10] = x[J.hPitch]; P[11] = x[J.hRoll] - (P[8] + pRoll) * 0.9;
    this.leg(P, 12, fA, hy + rl, pz - kick, 1, px, x[J.turnL], w, e, d.floor); this.leg(P, 16, fB, hy - rl, pz + kick, -1, px, x[J.turnR], w, e, d.floor);
    for (let i = 0; i < 8; i++) P[20 + i] = x[J.lP + i]; P[23] = Math.max(0.02, P[23]); P[27] = Math.max(0.02, P[27]); P[21] += 0.012 * breath; P[25] += 0.012 * breath;
    P[30] = breath; P[31] = d.floor ? 1 : 0; return P;
  }
  /** Csípő és térd a boka helyéből; a talp a kívánt dőlésben marad. A térd nem hajlik előre, a comb nem megy a hasba. */
  private leg(P: Float32Array, at: number, F: Foot, hipY: number, hipZ: number, sg: 1 | -1, px: number, turn: number, w: number, sit: number, floor: boolean): void {
    const dy = hipY - F.y, dz = F.z - hipZ, d = clamp(Math.hypot(dy, dz), 0.25, REACH), al = Math.atan2(dz, dy), be = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), kn = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
    P[at] = -(al + be); P[at + 1] = kn + REST; P[at + 2] = F.pitch - P[at] - P[at + 1]; P[at + 3] = -px / 0.84 - sg * w * 0.036 + sg * sit * (floor ? 0.10 : 0.07); P[28 + (sg > 0 ? 0 : 1)] = sg * turn;
  }
}

/** Forgatások ugyanazzal az előjellel, mint a shaderben: x: a tengely alatti pont hátrafelé, y: az elöl lévő balra, z: a tengely fölötti jobbra. */
export type V3 = [number, number, number];
const rX = (p: V3, y: number, z: number, a: number): void => { const c = Math.cos(a), s = Math.sin(a), u = p[1] - y, v = p[2] - z; p[1] = y + u * c - v * s; p[2] = z + u * s + v * c; };
const rY = (p: V3, x: number, z: number, a: number): void => { const c = Math.cos(a), s = Math.sin(a), u = p[0] - x, v = p[2] - z; p[0] = x + u * c + v * s; p[2] = z + v * c - u * s; };
const rZ = (p: V3, x: number, y: number, a: number): void => { const c = Math.cos(a), s = Math.sin(a), u = p[0] - x, v = p[1] - y; p[0] = x + u * c - v * s; p[1] = y + u * s + v * c; };
const pelvis = (P: ArrayLike<number>, p: V3): void => { rY(p, 0, 0, P[3]); rX(p, RIG.pelvisY, 0, P[4]); rZ(p, 0, RIG.pelvisY, P[5]); };
/** A kar egy pontja (nyugalmi helyzetben a könyök alatt) a kész pózban, a test rendszerében; `sg` 1: bal, −1: jobb. */
export function armPoint(P: ArrayLike<number>, sg: 1 | -1, p: V3): V3 {
  const a = sg > 0 ? 20 : 24; if (p[1] < RIG.elbowY + 0.001) rX(p, RIG.elbowY, 0, -P[a + 3]); rY(p, sg * RIG.elbowX, 0, -sg * P[a + 2]); rX(p, RIG.shoulderY, RIG.shoulderZ, -P[a]); rZ(p, sg * RIG.shoulderX, RIG.shoulderY, sg * P[a + 1]);
  rY(p, 0, 0, P[6]); rX(p, RIG.chestY, 0, P[7]); rZ(p, 0, RIG.chestY, P[8]); pelvis(P, p); p[0] += P[0]; p[1] += P[1]; p[2] += P[2]; return p;
}
/** A tenyér közepe és az ujjak iránya (egységvektor) a kész pózban. */
export function handAt(P: ArrayLike<number>, sg: 1 | -1, at: V3, dir: V3): void { at[0] = sg * RIG.handX; at[1] = RIG.handY; at[2] = 0.02; dir[0] = sg * (RIG.handX - 0.012); dir[1] = RIG.handY + 0.1; dir[2] = 0.02; armPoint(P, sg, at); armPoint(P, sg, dir); for (let i = 0; i < 3; i++) dir[i] = (at[i] - dir[i]) / 0.1007; }
/** A boka helye a kész pózban (próbához). */
export function ankleAt(P: ArrayLike<number>, sg: 1 | -1): V3 {
  const a = sg > 0 ? 12 : 16, p: V3 = [sg * RIG.hipX, RIG.ankleY, RIG.ankleZ], h: V3 = [sg * RIG.hipX, RIG.hipY, 0]; rX(p, RIG.kneeY, 0, P[a + 1]); rX(p, RIG.hipY, 0, P[a]); rZ(p, sg * RIG.hipX, RIG.hipY, P[a + 3]); pelvis(P, h);
  return [p[0] + h[0] - sg * RIG.hipX + P[0], p[1] + h[1] - RIG.hipY + P[1], p[2] + h[2] + P[2]];
}
