// A felhasznált Commons-fotók szerző- és licenclistája → public/data/credits.json (a névjegy mutatja).
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '../..'), n = (s: string) => s.normalize('NFC');
export function buildCredits(): number {
  const idx = new Map<string, any>(); for (const x of JSON.parse(fs.readFileSync(path.join(ROOT, 'reference/data/photos_index.json'), 'utf8'))) idx.set(n(x.file), x);
  const uf = path.join(ROOT, 'public/data/credits_used.json'), used = new Set<string>(fs.existsSync(uf) ? JSON.parse(fs.readFileSync(uf, 'utf8')).map(n) : []), out: unknown[] = [], P = path.join(ROOT, 'reference/photos');
  for (const g of fs.readdirSync(P).sort()) { if (g.startsWith('.')) continue; for (const f of fs.readdirSync(path.join(P, g)).sort()) { const x = idx.get(n(f)); if (!x) { if (/\.(jpe?g|png)$/i.test(f)) console.warn('nincs az indexben:', g, f); continue; } out.push({ file: n(f), title: x.title, author: x.author || 'ismeretlen', license: x.license, page: x.page, use: used.has(n(f)) ? 'texture' : 'reference' }); } }
  fs.writeFileSync(path.join(ROOT, 'public/data/credits.json'), JSON.stringify(out)); return out.length;
}
if (import.meta.main) console.log('credits.json', buildCredits(), 'fotó');
