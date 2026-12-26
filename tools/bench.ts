// Teljesítménymérés látható ablakban, 1728×1117 nézet, 1,5 képpontarány, kizárólagos GPU-zárral.
//   npm run bench -- [--view cab|outside|both] [--from 0] [--to 24.7] [--speed 60] [--accel 8] [--time 14] [--q "synth=1"] [--name x]
//   --full: teljes vonal gyorsítva (alap: 8×); --real: teljes vonal valós sebességgel (accel 1)
// A vonatot a mérő tolja egyenletes sebességgel; minden képkockában teljes render fut. Kimenet: out/bench/<név>.json és táblázat.
//   köz = két képkocka kezdete közti idő (a kijelző 60 Hz-éhez kötött); munka = JS + gl.finish (az összes CPU- és GPU-munka végéig)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { open, ROOT, waitHev, waitReady } from './browser.ts';

const a = process.argv.slice(2), has = (k: string) => a.includes(`--${k}`), opt = (k: string, d: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : d; };
const whole = has('full') || has('real'), from = +opt('from', '0') * 1000, to = Math.min(24650, +opt('to', whole ? '24.65' : '3') * 1000), speed = +opt('speed', '60') / 3.6, accel = +opt('accel', has('real') ? '1' : has('full') ? '8' : '1'), views = opt('view', 'both') === 'both' ? ['cab', 'outside'] : [opt('view', 'cab')], name = opt('name', 'bench');
const q = (v: number[], p: number) => { const s = [...v].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN; };
const S = await open({ w: 1728, h: 1117, dpr: 1.5, headless: false, exclusive: true, query: `time=${opt('time', '14')}&${opt('q', '')}` }), out: Record<string, unknown>[] = [];
try {
  await waitHev(S);
  for (const view of views) {
    await S.page.evaluate((v, s) => { const h = (window as any).__hev; h.freeze(true); h.setMode(v); h.setTrain(Math.max(s, 60)); }, view, from);
    await new Promise((r) => setTimeout(r, 500)); await waitReady(S.page, 240000); const load0 = os.loadavg()[0];
    const r = await S.page.evaluate(async (from: number, to: number, v: number) => {
      const h = (window as any).__hev, g = h.game, w = g.view, gl = w.renderer.getContext() as WebGL2RenderingContext, F: number[][] = [], T: number[][] = []; let s = Math.max(from, 60), last = 0, n = 0;
      w.renderer.setAnimationLoop(null); if (w.gpuTimer) { w.gpuTimer.record = true; w.gpuTimer.samples.length = 0; }
      await new Promise<void>((done) => { const step = (now: number) => {
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60, gap = last ? now - last : 0; last = now; s += v * dt; g.sim.player.s = s; const t = performance.now(); g.tick(0); const js = performance.now() - t; gl.finish(); const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const work = performance.now() - t, st = w.stats();
        if (gap) F.push([s, gap, work, js, st.calls, st.triangles, st.uploadMs, st.cullMs]); if (n++ % 120 === 0) T.push([s, st.heapMB, st.geometries, st.textures, st.chunksLoaded, st.gpuMB, st.programs]);
        if (s < to) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
      return { F, T, gpu: w.gpuTimer?.samples.splice(0) ?? [], size: [gl.drawingBufferWidth, gl.drawingBufferHeight], errors: h.errors.slice(0, 5) };
    }, from, to, speed * accel);
    const C = (i: number) => r.F.map((f) => f[i]), long = r.F.filter((f) => f[1] > 25), slow = r.F.filter((f) => f[2] > 16.7), stat = (v: number[]) => ({ median: q(v, 0.5), p95: q(v, 0.95), p99: q(v, 0.99), max: q(v, 1) });
    const res = { view, from, to, kmh: speed * 3.6, accel, size: r.size, frames: r.F.length, load: [load0, os.loadavg()[0]], gap: stat(C(1)), work: stat(C(2)), js: stat(C(3)), gpu: r.gpu.length ? stat(r.gpu) : null, upload: stat(C(6)), cull: stat(C(7)), callsMax: q(C(4), 1), trianglesMax: q(C(5), 1), long: long.map((f) => ({ km: +(f[0] / 1000).toFixed(3), gap: f[1], work: f[2], js: f[3], upload: f[6] })), slow: slow.length, series: r.T, errors: r.errors }; out.push(res);
    const f = (x: { median: number; p95: number; p99: number; max: number } | null) => (x ? [x.median, x.p95, x.p99, x.max].map((n) => n.toFixed(1).padStart(7)).join('') : '   nincs adat');
    console.log(`\n${view}  ${(from / 1000).toFixed(1)}–${(to / 1000).toFixed(1)} km  ${(speed * 3.6).toFixed(0)} km/h × ${accel}  ${r.size.join('×')}  ${r.F.length} képkocka  terhelés(1 perc) ${load0.toFixed(1)}→${os.loadavg()[0].toFixed(1)}\n             medián    p95    p99    max\nköz       ${f(res.gap)}\nmunka     ${f(res.work)}\nJS        ${f(res.js)}\nGPU       ${f(res.gpu)}\nfeltöltés ${f(res.upload)}\nvágás     ${f(res.cull)}\ncsúcs: ${res.callsMax} hívás, ${(res.trianglesMax / 1e6).toFixed(2)} M háromszög · 25 ms feletti köz: ${long.length}, 16,7 ms feletti munka: ${slow.length}${long.length ? ' @ ' + res.long.slice(0, 12).map((l) => `${l.km}(${l.gap.toFixed(0)})`).join(' ') : ''}`);
    const t0 = r.T[0], t1 = r.T.at(-1)!; console.log(`JS-heap ${t0[1].toFixed(0)}→${t1[1].toFixed(0)} MB, geometria ${t0[2]}→${t1[2]}, textúra ${t0[3]}→${t1[3]}, GPU ~${t0[5].toFixed(0)}→${t1[5].toFixed(0)} MB, shader ${t0[6]}→${t1[6]}`);
  }
  const dir = path.join(ROOT, 'out/bench'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ date: new Date().toISOString(), argv: a, results: out })); console.log(`\n→ out/bench/${name}.json`);
} finally { const u = [...new Set(S.log)].filter((l) => !l.includes('NaN')); if (u.length) console.log('KONZOL:\n' + u.slice(0, 10).map((l) => l.slice(0, 300)).join('\n')); await S.close(); }
