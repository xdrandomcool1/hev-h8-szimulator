// A Mac-csomag neve csak ASCII lehet: ékezetes fájlnévnél az Electron nem találja a saját segédfolyamatát, és indításkor összeomlik.
import fs from 'node:fs';
import { expect, it } from 'vitest';
it('az alkalmazás fájlneve ékezet nélküli', () => { const p = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')); expect(p.build.productName).toMatch(/^[\x20-\x7e]+$/); expect(fs.existsSync(new URL('../' + p.main, import.meta.url))).toBe(true); });
