// Hangok: minden kódból, WebAudio-val (nincs hangfájl). C: becsült hangszín, nem MXA-felvétel.
import { AXLES, overJoint } from '../sim/ride.ts';
import type { SimEvent, Simulation } from '../sim/contract.ts';

export class Sound {
  muted = false; volume = 0.8; private c: AudioContext | null = null; private out!: GainNode; private cabin!: BiquadFilterNode; private noise!: AudioBuffer; private g: Record<string, GainNode> = {}; private f: Record<string, BiquadFilterNode> = {}; private o: Record<string, OscillatorNode> = {}; private lastCyl = 0; private lastS = 0; private hornOn = false; private bellT = 0; private bellOn = false; private xT = 0;
  /** csak felhasználói művelet után szólalhat meg (böngészőszabály) */
  unlock(): void { if (!this.c) try { this.build(); } catch { this.c = null; } void this.c?.resume(); }
  toggle(): boolean { this.muted = !this.muted; return this.muted; }
  suspend(): void { void this.c?.suspend(); }
  private build(): void {
    const c = (this.c = new AudioContext()), n = c.sampleRate * 3; this.noise = c.createBuffer(1, n, c.sampleRate); const d = this.noise.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b = (b + 0.03 * w) / 1.03; d[i] = w * 0.35 + b * 5; }
    const comp = c.createDynamicsCompressor(); this.out = c.createGain(); this.out.gain.value = 0; this.cabin = c.createBiquadFilter(); this.cabin.type = 'lowpass'; this.cabin.frequency.value = 9000; this.cabin.connect(this.out); this.out.connect(comp); comp.connect(c.destination);
    const loop = (k: string, type: BiquadFilterType, freq: number, q = 0.7) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; s.loopStart = Math.random(); f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.cabin); s.start(0, Math.random() * 2); this.f[k] = f; this.g[k] = g; };
    loop('roll', 'lowpass', 200); loop('wind', 'bandpass', 700, 0.4); loop('air', 'highpass', 3200); loop('squeal', 'bandpass', 2350, 22); loop('rain', 'highpass', 1500);
    const osc = (k: string, type: OscillatorType, to: string) => { const o = c.createOscillator(), g = (this.g[to] ??= (() => { const q = c.createGain(); q.gain.value = 0; const lp = (this.f[to] = c.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(q); q.connect(this.cabin); return q; })()); void g; o.type = type; o.connect(this.f[to]); o.start(); this.o[k] = o; };
    osc('m1', 'sawtooth', 'motor'); osc('m2', 'triangle', 'motor'); osc('m3', 'triangle', 'motor'); osc('h1', 'sawtooth', 'horn'); osc('h2', 'sawtooth', 'horn'); this.o.h1.frequency.value = 311; this.o.h2.frequency.value = 392; osc('k1', 'square', 'comp'); this.o.k1.frequency.value = 47; this.f.comp.frequency.value = 260;
  }
  private set(k: string, v: number, t = 0.08): void { this.g[k].gain.setTargetAtTime(v, this.c!.currentTime, t); }
  private burst(freq: number, dur: number, gain: number, q = 1, type: BiquadFilterType = 'bandpass'): void { const c = this.c!; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); s.connect(f); f.connect(g); g.connect(this.cabin); s.start(t, Math.random() * 2, dur + 0.05); }
  private tone(freq: number, dur: number, gain: number, at = 0, type: OscillatorType = 'sine'): void { const c = this.c!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); o.connect(g); g.connect(this.cabin); o.start(t); o.stop(t + dur + 0.05); }
  chime(): void { if (!this.c || this.muted) return; this.tone(659, 0.9, 0.12); this.tone(523, 1.2, 0.12, 0.35); }
  event(e: SimEvent): void {
    if (!this.c || this.c.state !== 'running') return;
    if (e.type === 'contactor') { this.burst(1500, 0.05, 0.35, 2); this.burst(240, 0.09, 0.5, 1.5); }
    else if (e.type === 'door') { this.burst(4200, 0.7, 0.16, 0.6, 'highpass'); if (!e.open) for (let i = 0; i < 4; i++) this.tone(1180, 0.16, 0.06, i * 0.28, 'square'); window.setTimeout(() => this.c && this.burst(180, 0.16, 0.8, 1), e.open ? 1500 : 1900); }
    else if (e.type === 'horn') this.hornOn = e.on; else if (e.type === 'bell') { this.bellOn = e.on; this.bellT = 0; } else if (e.type === 'emergency') this.burst(2600, 2.2, 0.5, 0.5, 'highpass');
  }
  /** near: a legközelebbi záródó átjáró távolsága m-ben; outside: külső nézet; rain 0..1 */
  tick(sim: Simulation, dt: number, o: { outside: boolean; near: number; rain: number; run: boolean }): void {
    if (!this.c || this.c.state !== 'running') return; const i = sim.indicators, v = i.speedKmh, A = Math.abs(i.motorCurrent || i.brakeCurrent) / 450, T = this.c.currentTime;
    this.out.gain.setTargetAtTime(this.muted || !o.run ? 0 : this.volume, T, 0.05); this.cabin.frequency.setTargetAtTime(o.outside ? 14000 : 3600, T, 0.1);
    this.set('roll', Math.min(1, v / 55) ** 1.3 * 0.5); this.f.roll.frequency.setTargetAtTime(110 + v * 9, T, 0.1); this.set('wind', (v / 70) ** 2 * 0.16);
    const w = v * 11.5; this.o.m1.frequency.setTargetAtTime(28 + w * 0.5, T, 0.05); this.o.m2.frequency.setTargetAtTime(40 + w, T, 0.05); this.o.m3.frequency.setTargetAtTime(40 + w * 2.02, T, 0.05); this.f.motor.frequency.setTargetAtTime(500 + w * 1.6, T, 0.1); this.set('motor', v > 0.4 ? 0.02 + Math.min(1, A) * 0.1 : 0);
    const dc = dt > 0 ? (i.brakeCylinder - this.lastCyl) / dt : 0; this.lastCyl = i.brakeCylinder; this.set('air', Math.min(0.22, Math.abs(dc) * 0.16), 0.05); this.set('squeal', i.brakeCylinder > 0.5 && v > 1.2 && v < 18 ? 0.5 * Math.min(1, i.brakeCylinder) * (1 - v / 18) : 0, 0.15);
    this.set('comp', i.lamps.kompresszor ? 0.05 : 0, 0.3); this.set('horn', this.hornOn ? 0.22 : 0, 0.03); this.set('rain', o.rain * 0.09, 0.4);
    // sínillesztés: tengelyenként kopog, ugyanott, ahol a kocsi zökken (sim/ride.ts)
    { const s = sim.player.s, d = sim.player.dir, p = this.lastS; this.lastS = s; if (o.run && v > 3 && Math.abs(s - p) < 6) AXLES.forEach((a, k) => { if (overJoint(p - d * a, s - d * a)) this.burst(k < 2 ? 130 : 105, 0.09, (0.11 + Math.min(0.28, v / 230)) * (k < 2 ? 1 : 0.55), 1.2); }); }
    if (this.bellOn && (this.bellT -= dt) <= 0) { this.bellT = 0.24; this.tone(1960, 0.4, 0.09); this.tone(2930, 0.25, 0.04); } if (o.near < 130 && o.run && (this.xT -= dt) <= 0) { this.xT = 0.55; const g = 0.12 * (1 - o.near / 130); this.tone(1320, 0.35, g); this.tone(1990, 0.2, g * 0.5); }
  }
}
/** Bemondás a gép saját magyar hangjával (internet nélkül); ha nincs magyar hang, csak a gong és a felirat. */
export class Announcer {
  enabled = true; private voice: SpeechSynthesisVoice | null = null;
  constructor() { if (typeof speechSynthesis === 'undefined') return; const pick = () => { this.voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('hu') && v.localService) ?? null; }; pick(); speechSynthesis.addEventListener?.('voiceschanged', pick); }
  say(text: string): void { if (!this.enabled || !this.voice || typeof speechSynthesis === 'undefined') return; const u = new SpeechSynthesisUtterance(text); u.voice = this.voice; u.lang = 'hu-HU'; u.rate = 0.95; u.volume = 0.8; window.setTimeout(() => speechSynthesis.speak(u), 900); }
  stop(): void { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }
}
