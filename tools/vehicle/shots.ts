// MXA-képek a nézegetővel: node tools/vehicle/shots.ts spec.json out/mxa [--w 1400] [--h 900]. A spec egy lista: [{ "name": "x", ...Shot (viewer.ts) }]
import fs from 'node:fs';
import path from 'node:path';
import { open } from '../browser.ts';
const a = process.argv.slice(2), opt = (k: string, d: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a.splice(i, 2)[1] : d; }, w = +opt('w', '1400'), h = +opt('h', '933');
const spec = JSON.parse(fs.readFileSync(a[0], 'utf8')), dir = a[1] ?? 'out/mxa'; fs.mkdirSync(dir, { recursive: true });
const S = await open({ w, h, page: 'tools/vehicle/viewer.html' });
try {
  await S.page.waitForFunction(() => (window as any).__ready, { timeout: 60000 });
  for (const s of spec) { if (s.w) await S.page.setViewport({ width: s.w, height: s.h }); const r = await S.page.evaluate((q) => (window as any).__shot(q), s); const f = path.join(dir, `${s.name}.jpg`); await S.page.screenshot({ path: f as `${string}.jpg`, type: 'jpeg', quality: 90 }); console.log(f, JSON.stringify(r)); }
} catch (e) { console.error(e); } finally { const u = [...new Set(S.log)]; if (u.length) console.log('KONZOL:\n' + u.slice(0, 20).join('\n').slice(0, 6000)); await S.close(); }
