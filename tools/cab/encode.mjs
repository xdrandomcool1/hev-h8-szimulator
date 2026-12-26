// nyers RGB → webp (a cab_out.py hívja): node tools/cab/encode.mjs be.raw ki.webp méret
import sharp from 'sharp'; import fs from 'node:fs';
const [, , i, o, n] = process.argv; await sharp(fs.readFileSync(i), { raw: { width: +n, height: +n, channels: 3 } }).webp({ quality: 92, smartSubsample: true }).toFile(o);
