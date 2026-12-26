// A pálya textúrái: zúzottkő (szétszórt, sokszögletű kövek valódi magasságmezőből), talpfa, sín (futófelület + rozsdás oldal).
// Futtatás (Mac terminál, projektgyökér): node tools/tex/track.ts [ballast|wood|rail]
import { type Rgb, Field, cavity, clamp01, fbm, hash, hex, mix, mix3, save, smooth } from './lib.ts';

const jobs: Record<string, () => Promise<unknown>> = {
  /** 1,8 m-es csempe: ~5000 kő, 35–75 mm; minden kő néhány síkkal határolt poliéder, felülnézeti magasságmezőként */
  async ballast() {
    const N = 1024, S = 1.8, px = S / N, H = new Float32Array(N * N).fill(-0.05), id = new Float32Array(N * N), facet = new Float32Array(N * N); let k = 0; const r = () => hash(k++, 7, 91);
    for (let q = 0; q < 5200; q++) {
      const cx = r() * N, cy = r() * N, R = (0.017 + 0.022 * r() ** 1.5) / px, top = 0.012 + r() * 0.03 - (1 - q / 5200) * 0.022, planes: number[][] = [], n = 5 + Math.floor(r() * 3), a0 = r() * 6.283, tilt = r() * 0.55, ta = r() * 6.283;
      planes.push([Math.cos(ta) * tilt, Math.sin(ta) * tilt, top]);
      if (r() < 0.6) { const t2 = 0.35 + r() * 0.6, b = ta + 2 + r() * 2; planes.push([Math.cos(b) * t2, Math.sin(b) * t2, top + 0.004 * r()]); }
      for (let i = 0; i < n; i++) { const a = a0 + ((i + (r() - 0.5) * 0.7) / n) * 6.283, d = R * (0.62 + 0.5 * r()) * px, st = 1.6 + r() * 3; planes.push([-Math.cos(a) * st, -Math.sin(a) * st, top + d * st]); }
      const v = r(), ir = Math.ceil(R * 1.5);
      for (let y = -ir; y <= ir; y++) for (let x = -ir; x <= ir; x++) {
        let z = 1e9, f = 0; for (let p = 0; p < planes.length; p++) { const w = planes[p][0] * x * px + planes[p][1] * y * px + planes[p][2]; if (w < z) { z = w; f = p; } }
        const i = (((Math.floor(cy) + y) % N) + N) % N * N + ((((Math.floor(cx) + x) % N) + N) % N); if (z > H[i]) { H[i] = z; id[i] = v; facet[i] = hash(q, f, 3); }
      }
    }
    const h = new Field(N, N, H), g = Field.from(N, N, (u, v) => fbm(u, v, 24, 4, 5)), hh = h.map((v, i) => Math.max(v, -0.03) + g.d[i] * 0.0011), ao1 = cavity(hh, 9, 0.02, 0.9), ao2 = cavity(hh, 26, 0.035, 0.8), ao = ao1.map((v, i) => clamp01(v * 0.55 + ao2.d[i] * 0.45));
    const pal = [0x8f8a80, 0x77726a, 0xa39d92, 0x6a635c, 0x8a7a69, 0x9a958f, 0x5f5a55].map(hex);
    await save('track', 'ballast', { size: [S, S], height: hh, normalStrength: 1, ao, rough: ao.map((a, i) => 0.84 + 0.1 * (1 - a) + g.d[i] * 0.05), albedo: (i) => { const q = id[i] * pal.length, c = mix3(pal[Math.floor(q) % 7], pal[(Math.floor(q) + 1) % 7], (q % 1) * 0.6), l = mix(0.16, 1.08, ao.d[i] ** 1.25) * (0.88 + facet[i] * 0.24) * (1 + g.d[i] * 0.14); return [c[0] * l, c[1] * l * 0.985, c[2] * l * 0.96]; } });
  },
  /** talpfa: hosszirányú repedések, szürkült-barnás kátrányos felület; u = a talpfa hossza mentén, 1 m */
  async wood() {
    const W = 512, crack = Field.from(W, W, (u, v) => { const w = fbm(u, v, 4, 3, 21) * 0.05, a = fbm(u, v + w, 3, 4, 9, 0.6, 48), b = fbm(u, v + w, 2, 3, 33, 0.5, 20); return -0.006 * smooth(0.18, 0.42, Math.abs(b)) * 0 - 0.007 * smooth(0.32, 0.55, a) + a * 0.0009; }), grain = Field.from(W, W, (u, v) => fbm(u, v, 3, 5, 77, 0.6, 96)), st = Field.from(W, W, (u, v) => fbm(u, v, 3, 3, 55)), ao = cavity(crack, 5, 0.004, 0.9);
    const a: Rgb = hex(0x6f665b), b: Rgb = hex(0x4a3d32), c: Rgb = hex(0x8a8378);
    await save('track', 'wood', { size: [1, 1], height: crack, ao, rough: ao.map((v) => 0.8 + 0.15 * (1 - v)), albedo: (i) => { const q = mix3(mix3(a, b, clamp01(st.d[i] * 1.2 + 0.45)), c, clamp01(grain.d[i] * 0.8)), l = mix(0.3, 1, ao.d[i]) * (1 + grain.d[i] * 0.25); return [q[0] * l, q[1] * l, q[2] * l]; } });
  },
  /** sín: u 0–0,35 rozsdás oldal, 0,35–0,65 fényes futófelület (szélén átmenet), 0,65–1 kopott, sötét acél (váltó, keresztezés); v = 1 m a sín mentén */
  async rail() {
    const W = 256, zone = (u: number) => (u < 0.35 ? 0 : u < 0.65 ? 1 : 2), n = Field.from(W, W, (u, v) => fbm(u, v, 8, 5, 3)), n2 = Field.from(W, W, (u, v) => fbm(u, v, 5, 4, 19)), run = Field.from(W, W, (u, v) => fbm(u, v, 64, 2, 41, 0.5, 3)), band = (x: number) => { const u = (x + 0.5) / W, t = (u - 0.35) / 0.3; return smooth(0.03, 0.22, t) * smooth(0.99, 0.8, t); };
    const rust = hex(0x6b4a35), rust2 = hex(0x46342a), shine = hex(0xc9c8c4), dark = hex(0x55504a), F = (f: (z: number, x: number, i: number) => number) => Field.from(W, W, (u, _v, x, y) => f(zone(u), x, y * W + x));
    await save('track', 'rail', { size: [0.3, 1], clampEdges: true, height: F((z, _x, i) => (z === 0 ? n.d[i] * 0.0005 : 0)), ao: F(() => 1), rough: F((z, x, i) => (z === 0 ? 0.86 : z === 1 ? mix(0.75, 0.24 + run.d[i] * 0.05, band(x)) : 0.5 + n.d[i] * 0.1)), metal: F((z, x) => (z === 0 ? 0.05 : z === 1 ? mix(0.25, 0.92, band(x)) : 0.7)),
      albedo: (i, x) => { const z = zone((x + 0.5) / W), r = mix3(rust, rust2, clamp01(0.5 + n2.d[i] * 1.1)), l = 1 + n.d[i] * 0.25; if (z === 0) return [r[0] * l, r[1] * l, r[2] * l]; if (z === 1) { const c = mix3(r, shine, band(x)), k = 1 + run.d[i] * 0.08; return [c[0] * k, c[1] * k, c[2] * k]; } return [dark[0] * l, dark[1] * l, dark[2] * l]; } });
  },
};
const want = process.argv.slice(2); for (const [k, f] of Object.entries(jobs)) if (!want.length || want.includes(k)) { const t = Date.now(); await f(); console.log('track', k, Date.now() - t, 'ms'); }
