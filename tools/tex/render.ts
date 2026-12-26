// Alap textúrakészlet és egyben MINTA: node tools/tex/render.ts [név ...]
import { Field, cavity, cells, fbm, hex, mix, mix3, save, smooth, type Rgb } from './lib.ts';

const N = 1024, only = process.argv.slice(2), jobs: Record<string, () => Promise<unknown>> = {
  /** zúzottkő, 1,2 m-es csempe, 30–60 mm-es szemek */
  async ballast() {
    const S = 1.2, id = new Field(N), ed = new Field(N);
    const H = Field.from(N, N, (u, v, x, y) => {
      const wu = u + fbm(u, v, 6, 2, 5) * 0.012, wv = v + fbm(u, v, 6, 2, 9) * 0.012; let best = -1, bid = 0, be = 0;
      for (const [f, s, k] of [[22, 1, 1], [30, 40, 0.8], [38, 80, 0.62]]) { const c = cells(wu, wv, f, f, s, 0.95), e = smooth(0, 0.22, c.f2 - c.f1), tilt = (c.dx * Math.cos(c.id * 40) + c.dy * Math.sin(c.id * 40)) * 0.5, h = k * (e * (0.55 + 0.45 * c.id) + tilt * e * 0.4); if (h > best) { best = h; bid = (c.id * 7.13 + s) % 1; be = e; } }
      id.d[y * N + x] = bid; ed.d[y * N + x] = be; return (best * 0.026) + fbm(u, v, 64, 3, 3) * 0.0012;
    });
    const ao = cavity(H, 14, 0.012), g = Field.from(N, N, (u, v) => fbm(u, v, 48, 4, 21)), pal: Rgb[] = [hex(0x8f8a82), hex(0x77736d), hex(0x9c968c), hex(0x6f665d), hex(0x857a6e)];
    await save('render', 'ballast', { size: [S, S], height: H, ao, rough: ao.map((a, i) => 0.82 + 0.12 * (1 - a) + g.d[i] * 0.05), albedo: (i) => { const q = id.d[i] * pal.length, c = mix3(pal[Math.floor(q) % 5], pal[(Math.floor(q) + 1) % 5], q % 1), k = mix(0.42, 1, ao.d[i]) * (1 + g.d[i] * 0.16); return [c[0] * k, c[1] * k * 0.99, c[2] * k * 0.97]; } });
  },
  /** kopott aszfalt, 2 m */
  async asphalt() {
    const S = 2, st = new Field(N), H = Field.from(N, N, (u, v, x, y) => { const c = cells(u, v, 150, 150, 3), k = smooth(0.5, 0.15, c.f1) * (c.id > 0.35 ? 1 : 0.2); st.d[y * N + x] = k * c.id; return k * 0.0016 + fbm(u, v, 5, 5, 8) * 0.0022; });
    const big = Field.from(N, N, (u, v) => fbm(u, v, 3, 5, 31)), ao = cavity(H, 4, 0.002);
    await save('render', 'asphalt', { size: [S, S], height: H, ao, rough: st.map((k, i) => 0.93 - k * 0.14 + big.d[i] * 0.05), albedo: (i) => { const k = 0.30 + st.d[i] * 0.16 + big.d[i] * 0.045 - (1 - ao.d[i]) * 0.10; return [k * 1.01, k, k * 0.985]; } });
  },
  /** zsaluzott, öreg beton, 2,5 m */
  async concrete() {
    const S = 2.5, big = Field.from(N, N, (u, v) => fbm(u, v, 3, 6, 4)), pit = Field.from(N, N, (u, v) => { const c = cells(u, v, 60, 60, 12); return c.id > 0.86 ? smooth(0.28, 0.1, c.f1) : 0; }), fine = Field.from(N, N, (u, v) => fbm(u, v, 90, 3, 14));
    const H = Field.from(N, N, (_u, _v, x, y) => { const i = y * N + x; return big.d[i] * 0.003 - pit.d[i] * 0.003 + fine.d[i] * 0.0006; }), stain = Field.from(N, N, (u, v) => fbm(u, v, 5, 4, 77, 0.55, 2));
    await save('render', 'concrete', { size: [S, S], height: H, ao: pit.map((p) => 1 - p * 0.5), rough: big.map((b) => 0.88 + b * 0.08), albedo: (i) => { const k = 0.64 + big.d[i] * 0.09 + fine.d[i] * 0.035 - pit.d[i] * 0.14 - Math.max(0, stain.d[i]) * 0.16; return [k, k * 0.985, k * 0.95]; } });
  },
  /** nyírt, kicsit száraz gyep felülnézetből, 2 m */
  async grass() {
    const S = 2, H = new Field(N), tone = new Field(N); let sd = 1; const r = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; };
    for (let k = 0; k < 90000; k++) { // rövid, ívelt szálak, a későbbi takarja a korábbit
      let x = r() * N, y = r() * N, a = r() * 6.283; const L = 9 + r() * 20, t = r(), b = (r() - 0.5) * 0.12, top = 0.25 + 0.75 * (k / 90000);
      for (let i = 0; i < L; i++) { x += Math.cos(a); y += Math.sin(a); a += b; const h = top * (0.5 + 0.5 * Math.sin((i / L) * Math.PI)); for (const [dx, q] of [[0, 1], [1, 0.8]]) { const ix = (((Math.floor(x + dx) % N) + N) % N) + (((Math.floor(y) % N) + N) % N) * N; if (h * q >= H.d[ix] * 0.96) { H.d[ix] = h * q; tone.d[ix] = t; } } }
    }
    const big = Field.from(N, N, (u, v) => fbm(u, v, 4, 5, 6)), hm = H.map((h) => h * 0.03), ao = cavity(hm, 6, 0.016), gr = [hex(0x5b6d2f), hex(0x6f7f3a), hex(0x8b8a4a), hex(0x4a5a2a)];
    await save('render', 'grass', { size: [S, S], height: hm, normalStrength: 0.6, ao, rough: ao.map((a) => 0.95 - a * 0.12), albedo: (i) => { const dry = smooth(0.72, 1, tone.d[i] + big.d[i] * 0.35), c = mix3(mix3(gr[3], gr[tone.d[i] > 0.5 ? 1 : 0], tone.d[i]), gr[2], dry * 0.8), k = mix(0.35, 1, H.d[i]) * mix(0.6, 1, ao.d[i]) * (1 + big.d[i] * 0.12); return [c[0] * k, c[1] * k, c[2] * k]; } });
  },
};
for (const [k, f] of Object.entries(jobs)) if (!only.length || only.includes(k)) { const t = Date.now(); await f(); console.log(k, `${Date.now() - t} ms`); }
