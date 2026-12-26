// Képernyőkép-készítő. Használat (Mac terminál, projektgyökér):
//   npm run shot -- spec.json [kimeneti mappa=out/shots] [--w 1600] [--h 1000] [--dpr 1] [--q "layers=terrain,track&time=10"]
// spec.json: [{ "name": "x", ...egy a lentiek közül..., "time": 14, "wait": 0 }]
//   "track": { km, d, up, tkm, td, tup, fov }  kamera a kifelé vágányhoz kötve (d: + jobbra, up: sínkorona felett)
//   "free":  { x, y, h, tx, ty, th, fov }      világkoordináta
//   "mode":  "cab" | "saloon" | "outside", "s": 1100, "yaw": 0, "pitch": 0
//   "eval":  tetszőleges JS a kép előtt (window.__hev elérhető)
import fs from 'node:fs';
import path from 'node:path';
import { open, waitReady } from './browser.ts';

const a = process.argv.slice(2), opt = (k: string, d: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a.splice(i, 2)[1] : d; };
const w = +opt('w', '1600'), h = +opt('h', '1000'), dpr = +opt('dpr', '1'), q = opt('q', '');
const spec = JSON.parse(fs.readFileSync(a[0], 'utf8')), dir = a[1] ?? 'out/shots';
fs.mkdirSync(dir, { recursive: true });
const S = await open({ w, h, dpr, query: q });
try {
  await S.page.waitForFunction(() => (window as any).__hev, { timeout: 120000 });
  await S.page.evaluate(() => (window as any).__hev.freeze(true));
  for (const s of spec) {
    await S.page.evaluate((s) => {
      const v = (window as any).__hev; if (s.time !== undefined) v.setTime(s.time); if (s.s !== undefined) v.setTrain(s.s);
      if (s.track) v.setTrackCam(s.track); else if (s.free) v.setFree(s.free); else v.setMode(s.mode ?? 'cab', s.yaw ?? 0, s.pitch ?? 0);
      if (s.eval) (0, eval)(s.eval);
    }, s);
    await new Promise((r) => setTimeout(r, 400)); await waitReady(S.page); await new Promise((r) => setTimeout(r, 400 + (s.wait ?? 0)));
    const st = await S.page.evaluate(() => (window as any).__hev.stats()); const f = path.join(dir, `${s.name}.png`);
    await S.page.screenshot({ path: f as `${string}.png` });
    console.log(f, `| ${(st.triangles / 1e6).toFixed(2)} M háromszög, ${st.calls} hívás, ${st.chunksLoaded} darab`);
  }
} finally {
  const uniq = [...new Set(S.log)]; if (uniq.length) console.log('KONZOL:\n' + uniq.slice(0, 30).join('\n')); await S.close();
}
