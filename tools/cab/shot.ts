// Fülkeképek az önálló nézőből: node tools/cab/shot.ts [név,név...]  → out/fulke/<név>.png. A két fotó kamerája: tools/cab/cams.json (campose.py).
import fs from 'node:fs';
import { open } from '../browser.ts';
const cams = JSON.parse(fs.readFileSync('tools/cab/cams.json', 'utf8')), want = (process.argv[2] ?? '').split(',').filter(Boolean);
const look = (yaw: number, pitch: number, fov = 62, pos = [0, 2.1, -7.85]) => { const y = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180, cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p); return { pos, fov, rot: [[cy, -sy * sp, -sy * cp], [0, cp, -sp], [sy, cy * sp, cy * cp]] }; };
const run = { controls: { villa: 7, menetgomb: 1, rolo: 1 }, ind: { speedKmh: 47, motorCurrent: 210, lineVoltage: 1080, notch: 13 }, lamps: { ajto_zarva: true } };
const all: Record<string, { w: number; h: number; v: object }> = {
  m23: { w: 1280, h: 960, v: { ...cams.p23, sun: [-62, 42], controls: { rolo: 2 } } }, m11: { w: 1400, h: 1050, v: { ...cams.p11, sun: [-150, 60], controls: { rolo: 0 }, lamps: { ajto_nyitva_jobb: true } } },
  elore: { w: 1400, h: 900, v: { ...look(0, -6), ...run } }, pult: { w: 1400, h: 900, v: { ...look(0, -36), ...run } }, bal: { w: 1400, h: 900, v: { ...look(-52, -30), ...run } }, jobb: { w: 1400, h: 900, v: { ...look(48, -28), ...run } },
  hatra: { w: 1400, h: 900, v: { ...look(200, -12, 78, [0.15, 2.05, -8.55]), ...run } }, ej: { w: 1400, h: 900, v: { ...look(0, -24), ...run, night: 1, lamps: { ajto_zarva: true, villamosfek: true, legfek: true, fenyszoro: true, kompresszor: true } } },
  tukor: { w: 1400, h: 900, v: { ...look(66, 4, 34), ...run } }, eso: { w: 1400, h: 900, v: { ...look(0, -4), ...run, rain: 0.8, controls: { ...run.controls, ablaktorlo: 1 } } }, hover: { w: 1400, h: 900, v: { ...look(-10, -30), ...run, hover: [-0.52, 0.12] } },
};
const S = await open({ w: 1400, h: 900, page: 'tools/cab/test.html' });
try {
  await S.page.waitForFunction(() => (window as never as { __cab: unknown }).__cab, { timeout: 45000 });
  for (const [k, s] of Object.entries(all).filter(([k]) => !want.length || want.includes(k))) {
    await S.page.setViewport({ width: s.w, height: s.h, deviceScaleFactor: 1 });
    const [st, d] = await S.page.evaluate((v, w, h) => { const c = (window as any).__cab; c.renderer.setSize(w, h, false); c.cam.aspect = w / h; const st = c.show(v); return [st, c.renderer.domElement.toDataURL('image/png')]; }, s.v as never, s.w, s.h);
    fs.writeFileSync(`out/fulke/${k}.png`, Buffer.from(d.split(',')[1], 'base64')); console.log(k, JSON.stringify(st));
  }
} catch (e) { console.log(String(e)); } finally { const u = [...new Set(S.log)]; if (u.length) console.log('KONZOL:\n' + u.slice(0, 8).join('\n').slice(0, 3000)); await S.close(); }
