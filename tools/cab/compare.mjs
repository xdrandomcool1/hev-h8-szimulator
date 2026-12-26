// Összevető képek: node tools/cab/compare.mjs [előtag] → out/fulke/osszevet_2023.jpg, osszevet_2011.jpg (bal: fotó, jobb: modell). Előfeltétel: p23.jpg, p11.jpg (kicsinyített fotók), m23.png, m11.png
import sharp from 'sharp';
const O = 'out/fulke/'; for (const [y, p, m] of [['2023', 'p23.jpg', 'm23.png'], ['2011', 'p11.jpg', 'm11.png']]) {
  const a = await sharp(O + p).resize(1100, 825).toBuffer(), b = await sharp(O + m).resize(1100, 825).removeAlpha().toBuffer();
  await sharp({ create: { width: 2210, height: 825, channels: 3, background: '#fff' } }).composite([{ input: a, left: 0, top: 0 }, { input: b, left: 1110, top: 0 }]).jpeg({ quality: 90 }).toFile(`${O}osszevet_${y}.jpg`);
}
