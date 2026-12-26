// Fotó ↔ játék összevetés. Használat (Mac terminál): node tools/compare.ts docs/osszevetes/spec/01.json [docs/osszevetes]
// spec: [{ "name": "01_rakosfalva_a", "photo": "01_rakosfalva/2023-..." (a fájlnév részlete is elég), "title": "Rákosfalva, Gödöllő felé", "time": 14,
//          "track"|"free"|"mode"...: mint a tools/shot.ts-ben }]   A játékbeli kép a fotó képarányával készül. "photo": null → „nincs fotó” felirat.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT, open, waitReady } from './browser.ts';

const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), dir = process.argv[3] ?? 'docs/osszevetes', nfc = (s: string) => s.normalize('NFC');
const P = path.join(ROOT, 'reference/photos'), files = fs.readdirSync(P).filter((g) => !g.startsWith('.')).flatMap((g) => fs.readdirSync(path.join(P, g)).map((f) => path.join(g, f)));
const credits = new Map<string, any>(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/credits.json'), 'utf8')).map((c: any) => [c.file, c]));
const find = (q: string) => { const [g, r] = q.includes('/') ? [q.slice(0, q.indexOf('/')), q.slice(q.indexOf('/') + 1)] : ['', q]; const m = files.filter((f) => nfc(f).startsWith(g) && nfc(f).includes(nfc(r))); if (!m.length) throw new Error('nincs ilyen fotó: ' + q); return m[0]; };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
fs.mkdirSync(dir, { recursive: true });
const S = await open({ w: 1200, h: 900 }), H = 720;
try {
  await S.page.waitForFunction(() => (window as any).__hev, { timeout: 120000 }); await S.page.evaluate(() => { (window as any).__hev.freeze(true); (window as any).__hev.game.ui.hudOn = false; });
  for (const s of spec) {
    const f = s.photo ? path.join(P, find(s.photo)) : null, meta = f ? await sharp(f).rotate().toBuffer({ resolveWithObject: true }) : null, asp = meta ? meta.info.width / meta.info.height : 4 / 3, w = Math.round(H * asp);
    await S.page.setViewport({ width: w, height: H, deviceScaleFactor: 1.5 });
    await S.page.evaluate((s) => { const v = (window as any).__hev; if (s.time !== undefined) v.setTime(s.time); if (s.s !== undefined) v.setTrain(s.s); if (s.track) v.setTrackCam(s.track); else if (s.free) v.setFree(s.free); else v.setMode(s.mode ?? 'cab', s.yaw ?? 0, s.pitch ?? 0); if (s.eval) (0, eval)(s.eval); }, s);
    await new Promise((r) => setTimeout(r, 500)); await waitReady(S.page); await new Promise((r) => setTimeout(r, 600 + (s.wait ?? 0)));
    const game = await sharp(await S.page.screenshot()).resize(w, H).toBuffer(), c = f ? credits.get(nfc(path.basename(f))) : null;
    const photo = meta ? await sharp(meta.data).resize(w, H).toBuffer() : await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}"><rect width="100%" height="100%" fill="#ddd"/><text x="50%" y="50%" font-family="Helvetica" font-size="30" text-anchor="middle" fill="#333">Nincs használható szabad fotó</text></svg>`)).png().toBuffer();
    const cap = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2 + 12}" height="44"><rect width="100%" height="100%" fill="#10201a"/><g font-family="Helvetica" font-size="17" fill="#f3f1e8"><text x="12" y="28">${esc(s.title ?? s.name)} | fotó: ${esc(c ? `${c.author}, ${c.license}` : 'nincs')}</text><text x="${w + 24}" y="28">szimulátor</text></g></svg>`);
    const out = path.join(dir, `${s.name}.jpg`); await sharp({ create: { width: w * 2 + 12, height: H + 44, channels: 3, background: '#10201a' } }).composite([{ input: photo, left: 0, top: 44 }, { input: game, left: w + 12, top: 44 }, { input: cap, left: 0, top: 0 }]).jpeg({ quality: 84 }).toFile(out); console.log(out);
  }
} finally { if (S.log.length) console.log('KONZOL:\n' + [...new Set(S.log)].slice(0, 15).join('\n')); await S.close(); }
