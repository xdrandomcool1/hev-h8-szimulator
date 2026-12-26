// A fülke feliratatlasza (táblák, skálák, KK-lapok). Futtatás (Mac terminál, projektgyökér): node tools/cab/atlas.mjs
// Kimenet: public/tex/cab/atlas.webp + tools/cab/atlas.json (cellák UV-ban, v felfelé). A cellák mm-ben vannak megadva.
import sharp from 'sharp';
import fs from 'node:fs';
const W = 2048, H = 1280, F = 'DIN Alternate, DIN Condensed, Helvetica Neue, Arial, sans-serif';
const cells = [];
const cell = (name, w, h, k, svg) => cells.push({ name, w, h, k, svg });
const T = (x, y, s, size, o = {}) => `<text x="${x}" y="${y}" font-family="${o.f ?? F}" font-size="${size}" fill="${o.c ?? '#e9e6da'}" text-anchor="${o.a ?? 'middle'}" font-weight="${o.w ?? 400}" ${o.x ?? ''} opacity="${o.o ?? 1}">${s}</text>`;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const scratches = (w, h, n, c, op = 0.35, sw = 0.12) => { let s = ''; for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * 6.28, l = (0.05 + rnd() * 0.3) * Math.min(w, h); s += `<path d="M${x} ${y}q${Math.cos(a) * l * 0.5 + rnd()} ${Math.sin(a) * l * 0.5} ${Math.cos(a) * l} ${Math.sin(a) * l}" stroke="${c}" stroke-width="${sw * (0.5 + rnd())}" fill="none" opacity="${op * (0.3 + rnd() * 0.7)}"/>`; } return s; };
const specks = (w, h, n, c, op = 0.5, r = 0.5) => { let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${rnd() * w}" cy="${rnd() * h}" r="${r * (0.2 + rnd())}" fill="${c}" opacity="${op * rnd()}"/>`; return s; };

cell('white', 6, 6, 6, '<rect width="6" height="6" fill="#fff"/>');
// --- Ganz KK kapcsolólapok (58 mm; felfelé = a kocsi eleje). A 2023-as fotóról.
const kk = (nums, s = 58) => {
  const m = s / 2, r = s * 0.36; let g = `<rect width="${s}" height="${s}" fill="#24231f"/><rect x="1.3" y="1.3" width="${s - 2.6}" height="${s - 2.6}" rx=".8" fill="#d6d2c4"/>`;
  g += specks(s, s, 26, '#8d8671', 0.35, 0.8) + scratches(s, s, 16, '#6d6657', 0.5);
  for (const [t, a] of nums) { const x = m + Math.sin(a) * r, y = m - Math.cos(a) * r; g += T(x, y + 2.5, t, 7, { c: '#1d1c1a' }) + `<path d="M${m + Math.sin(a) * s * 0.23} ${m - Math.cos(a) * s * 0.23}L${m + Math.sin(a) * s * 0.28} ${m - Math.cos(a) * s * 0.28}" stroke="#333" stroke-width=".35"/>`; }
  return g + T(s - 3, s - 3.2, 'GANZ KK', 5, { c: '#1d1c1a', a: 'end' });
};
const P = Math.PI;
cell('kk01', 58, 58, 4.6, kk([['0', 0], ['1', P / 2]])); cell('kk0123', 58, 58, 4.6, kk([['0', 0], ['1', P / 2], ['2', P], ['3', -P / 2]]));
cell('kk0102', 58, 58, 4.6, kk([['0', 0], ['1', P / 2], ['0', P], ['2', -P / 2]]));
cell('kkbig', 80, 80, 3.4, `<rect width="80" height="80" fill="#24231f"/><rect x="1.5" y="1.5" width="77" height="77" rx="1" fill="#cfcbbd"/>${specks(80, 80, 40, '#857d68', 0.35, 1)}${scratches(80, 80, 20, '#6d6657', 0.5)}${T(40, 12, '0', 7, { c: '#222' })}${T(70, 42, 'I', 7, { c: '#222' })}<circle cx="13" cy="66" r="4" fill="#8f8b80"/>${T(76, 75, 'GANZ KK', 5, { c: '#222', a: 'end' })}${T(24, 74, '~380V 25A', 3.2, { c: '#444' })}`);
// --- gravírozott táblák (52×17)
const plate = (name, lines, w = 52, h = 17, k = 6) => cell(name, w, h, k, `<rect width="${w}" height="${h}" fill="#c9c6ba"/><rect x=".9" y=".9" width="${w - 1.8}" height="${h - 1.8}" fill="#1f1e1c"/>${specks(w, h, 30, '#87816f', 0.4, 0.35)}${scratches(w, h, 9, '#b8b2a0', 0.45)}${lines.map((l, i) => T(w / 2, h / 2 + 1.7 + (i - (lines.length - 1) / 2) * 5.2, l, lines.length > 1 ? 4.1 : 4.8, { c: '#e6e2d2' })).join('')}`);
plate('t_hangos', ['Hangosítás']); plate('t_feszrele', ['Feszültség relé']); plate('t_torlo', ['Ablaktörlő']); plate('t_leptet', ['Léptető jelfogó']);
plate('t_komp2', ['I. segéd-kompresszor', 'I-II. kompresszor']); plate('t_komp', ['Kompresszor']); plate('t_futes', ['Fűtés I.']); plate('t_futes2', ['Fűtés II.']); plate('t_ures', ['']); plate('t_sip', ['Síp']);
plate('t_ajtozar', ['Ajtó zárás'], 34, 15);
// --- a jobb pultrész műszertáblái (sárgarézszínű, 46×13)
const brass = (name, t, w = 46, h = 13) => cell(name, w, h, 6, `<rect width="${w}" height="${h}" fill="#8b8359"/><rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" fill="#3a3629"/>${scratches(w, h, 8, '#c7bd8a', 0.4)}${T(w / 2, h / 2 + 1.5, t, 4.2, { c: '#efe9cf' })}`);
brass('n_fotart', 'Főlégtartály'); brass('n_fovez', 'Fővezeték'); brass('n_aram', 'Motoráram'); brass('n_fesz', 'Vonalfeszültség'); brass('n_seb', 'Sebesség'); brass('n_faram', 'Fékáram'); brass('n_fok', 'Fokozat'); brass('n_ures', '');
// --- billenőkapcsolók lapjai (44×79), jobb pultrész
const sw = (name, top, bot, w = 44.5, h = 79, k = 4.2) => cell(name, w, h, k, `<rect width="${w}" height="${h}" fill="#b9b288"/><rect x=".7" y=".7" width="${w - 1.4}" height="${h - 1.4}" fill="#2c2a22"/>${specks(w, h, 30, '#8c855f', 0.35, 0.5)}${scratches(w, h, 14, '#a59d74', 0.4, 0.16)}<rect x="${w / 2 - 7}" y="24" width="14" height="32" fill="#0b0b0a"/>${top.map((l, i) => T(w / 2, 17.5 + i * 5.4, l, 4.9)).join('')}${bot.map((l, i) => T(w / 2, 65 + i * 5, l, 4.9)).join('')}`);
sw('s1', ['Zárófény'], []); sw('s2', [], ['Szükségüzem']); sw('s3', ['Szellőző'], []); sw('s4', [], ['Ki']); sw('s5', [], ['Vészmegvilágítás']); sw('s6', [], ['Oldás bal']); sw('s7', [], ['Oldás jobb']); sw('s8', ['Menetrendtábla', 'világítás'], []); sw('s9', ['Fényszóró'], []); sw('s10', ['Fény', 'F'], ['Vissza']);
sw('l1', ['Utastér', 'világítás'], [], 44, 83, 3.6); sw('l2', ['Fülke', 'világítás'], [], 44, 83, 3.6); sw('l3', ['Műszer', 'világítás'], [], 44, 83, 3.6); sw('l4', ['Áramszedő'], ['Le'], 44, 83, 3.6); sw('l5', ['Főáramkör'], ['Ki'], 44, 83, 3.6); sw('l6', ['Rögzítőfék'], ['Old'], 44, 83, 3.6);
// --- álló műszerek skálái (54×116): a tartomány 12..104 mm közt fut, alul a legkisebb érték
const dial = (name, max, step, minor, unit, o = {}) => {
  const y = (v) => 104 - (v / max) * 92; let g = `<rect width="54" height="116" fill="#111210"/><rect x="1" y="1" width="52" height="114" fill="none" stroke="#2b2c28" stroke-width="1"/>`;
  for (let v = 0; v <= max + 1e-6; v += minor) { const M = Math.abs(v / step - Math.round(v / step)) < 1e-6; g += `<path d="M${M ? 27 : 32} ${y(v)}H40" stroke="#e9e7da" stroke-width="${M ? 0.9 : 0.45}"/>`; if (M) g += T(25, y(v) + 2.6, String(Math.round(v)), 7.4, { a: 'end' }); }
  g += `<path d="M40 ${y(0)}V${y(max)}" stroke="#e9e7da" stroke-width=".6"/>` + (o.red ? `<path d="M42.6 ${y(o.red[0])}V${y(o.red[1])}" stroke="#c8321e" stroke-width="2"/>` : '') + (o.green ? `<path d="M42.6 ${y(o.green[0])}V${y(o.green[1])}" stroke="#3f9a45" stroke-width="2"/>` : '');
  return cell(name, 54, 116, 4.1, g + T(4, 62, unit, 6.6, { a: 'start', o: 0.95 }) + T(5, 112.5, 'Ganz', 3.6, { a: 'start', o: 0.7 }));
};
dial('d_aram', 500, 100, 20, 'A', { red: [420, 500] }); dial('d_fesz', 1500, 500, 100, 'V', { green: [900, 1200] }); dial('d_fotart', 15, 5, 1, 'kp/cm²', { green: [7, 9] }); dial('d_fovez', 10, 2, 0.5, 'kp/cm²', {}); dial('d_faram', 500, 100, 20, 'A', {}); dial('d_fok', 24, 4, 1, 'fok.', {});
// --- kör manométer (100 mm), kettős skála helyett egy: 0–10 bar, 270°
{ let g = '<circle cx="50" cy="50" r="50" fill="#cfd2c4"/>'; for (let i = 0; i <= 50; i++) { const a = (-135 + i * 5.4) * P / 180, M = i % 5 === 0, r = M ? 36 : 39; g += `<path d="M${50 + Math.sin(a) * r} ${50 - Math.cos(a) * r}L${50 + Math.sin(a) * 43} ${50 - Math.cos(a) * 43}" stroke="#1b1c19" stroke-width="${M ? 1.1 : 0.5}"/>`; if (i % 10 === 0) g += T(50 + Math.sin(a) * 29, 50 - Math.cos(a) * 29 + 3, String(i / 5), 8, { c: '#1b1c19' }); }
  cell('d_mano', 100, 100, 2.9, g + T(50, 36, 'Fékhenger', 5.5, { c: '#1b1c19' }) + T(50, 72, 'bar', 7, { c: '#1b1c19' }) + T(50, 82, 'kl. 1,6', 4, { c: '#333' })); }
// --- a villa sárgaréz köríve: középpont = 75,75; „Előre” 0 … a hátsó oldalon „Hátra” (a 2011-es fotóról: P S T • Előre O T S Hátra)
export const VILLA = [-64, -47, -30, -12, 4, 20, 36, 52, 68]; // fok, a jobb oldaltól; index = állás (a 2011-es fotón: 0 kb. -12°, Előre +5°, Hátra -45°)
{ let g = '<circle cx="75" cy="75" r="74" fill="#a59458"/><circle cx="75" cy="75" r="72.5" fill="none" stroke="#5c5230" stroke-width=".5"/>' + scratches(150, 150, 60, '#5c5230', 0.4, 0.25) + scratches(150, 150, 40, '#e5d79a', 0.4, 0.2);
  const L = ['S', 'T', '•', '0', '•', 'T', 'S', 'P', 'SÖ'];
  VILLA.forEach((a, i) => { const t = (a * P) / 180, x = 75 + Math.cos(t) * 52, y = 75 - Math.sin(t) * 52; g += T(0, 3.4, L[i], 10, { c: '#17150c', x: `transform="translate(${x} ${y}) rotate(${270 - a})"` }); });
  const arc = (s, a, r) => { const t = (a * P) / 180; return T(0, 0, s, 8.6, { c: '#17150c', x: `transform="translate(${75 + Math.cos(t) * r} ${75 - Math.sin(t) * r}) rotate(${270 - a})"` }); };
  cell('villa', 150, 150, 2.2, g + arc('Előre', 14, 64) + arc('Hátra', -50, 64)); }
// --- villamos fékkar íves skálája (120×120, középpont 60,60), sáv r 44..58
export const FEK = [199, 184, 169, 154, 139, 124];
{ let g = '<circle cx="60" cy="60" r="60" fill="#23211c"/>' + scratches(120, 120, 40, '#b8b2a0', 0.4, 0.2); FEK.forEach((a, i) => { const t = (a * P) / 180; g += T(0, 3, ['0', 'LE', '1', '2', '3', '4'][i], 8, { x: `transform="translate(${60 + Math.cos(t) * 50} ${60 - Math.sin(t) * 50}) rotate(${270 - a})"` }); }); cell('fek', 120, 120, 2.4, g); }
// --- Knorr-szelep fokozattárcsája (100, középpont 50,50)
{ let g = '<circle cx="50" cy="50" r="50" fill="#2c2a26"/>'; for (let i = 0; i < 40; i++) { const a = i * 9 * P / 180; g += `<path d="M${50 + Math.cos(a) * 36} ${50 + Math.sin(a) * 36}L${50 + Math.cos(a) * (i % 5 ? 45 : 48)} ${50 + Math.sin(a) * (i % 5 ? 45 : 48)}" stroke="#d2cbb4" stroke-width="1.05"/>`; } cell('knorr', 100, 100, 2, g + specks(100, 100, 80, '#8a7a58', 0.45, 1)); }
// --- utastájékoztató előlap (205×88) a 2011-es fotóról; a kijelzőablak: x 62..140, y 16..38
cell('pis', 205, 88, 2.7, `<rect width="205" height="88" fill="#c3c1bd"/>${specks(205, 88, 60, '#8a8780', 0.3, 0.8)}${scratches(205, 88, 25, '#7b7871', 0.35, 0.25)}<rect x="58" y="12" width="86" height="30" fill="#17170f"/>${T(101, 9.5, 'HEVSET 01', 5.2, { c: '#33322f' })}${T(27, 38, 'HNG', 4.4, { c: '#33322f' })}${T(27, 71, 'STOP', 4.4, { c: '#33322f' })}${T(72, 55, 'KIJELZŐ', 4.4, { c: '#33322f' })}${T(122, 55, 'MEGSZAKÍT', 4.4, { c: '#33322f' })}${T(178, 45, 'JÁRAT', 4.4, { c: '#33322f' })}`);
// --- rádió előlap (150×48)
{ let g = '<rect width="150" height="48" rx="3" fill="#26251f"/><rect x="38" y="7" width="52" height="24" rx="1.5" fill="#10130f"/>'; for (let i = 0; i < 9; i++) g += `<path d="M96 ${9 + i * 3.6}H146" stroke="#0c0c0a" stroke-width="1.3"/>`; for (let i = 0; i < 4; i++) g += `<rect x="${38 + i * 14}" y="36" width="9" height="6" rx="2.4" fill="#8f8a78"/>`; cell('radio', 150, 48, 2.6, g + '<rect x="28" y="9" width="7" height="6" rx="2.4" fill="#8f8a78"/><rect x="28" y="19" width="7" height="6" rx="2.4" fill="#8f8a78"/><rect x="82" y="10" width="6" height="16" rx="2.4" fill="#8f8a78"/>'); }
// --- matricák, tábla, papír
cell('villam', 50, 82, 2.6, '<rect width="50" height="82" rx="6" fill="#f1efe2"/><rect x="6" y="14" width="38" height="54" fill="#f2c400"/><path d="M28 20L16 44L25 41L20 62L36 35L27 38Z" fill="#141310"/>');
cell('szalag', 118, 9, 4, `<rect width="118" height="9" fill="#a58f55"/>${specks(118, 9, 40, '#5a4a28', 0.4, 0.7)}`);
cell('papir', 210, 148, 1.2, `<rect width="210" height="148" fill="#e9e6d8"/>${T(105, 18, 'MENETREND', 11, { c: '#222' })}${Array.from({ length: 13 }, (_, i) => `<path d="M12 ${30 + i * 8.6}H198" stroke="#555" stroke-width=".7"/>`).join('')}<path d="M80 24V140M125 24V140M160 24V140" stroke="#555" stroke-width=".7"/>`);
cell('adattabla', 44, 30, 4, `<rect width="44" height="30" fill="#b7b5aa"/><rect x="1" y="1" width="42" height="28" fill="none" stroke="#444" stroke-width=".5"/>${Array.from({ length: 4 }, (_, i) => `<path d="M3 ${8 + i * 6}H41M16 ${4}V26M29 4V26" stroke="#444" stroke-width=".4"/>`).join('')}`);
cell('knorrtabla', 60, 60, 2, `<rect width="60" height="60" fill="#9a9484"/><rect x="2.5" y="2.5" width="55" height="55" fill="#d2ccbc"/><path d="M30 8L52 30L30 52L8 30Z" fill="none" stroke="#3a3830" stroke-width="2.2"/>`);
cell('henger', 40, 16, 3, `<rect width="40" height="16" fill="#e8e8e4"/>${T(20, 11, 'HÉV', 9, { c: '#222' })}`);

// csomagolás (skyline)
const pad = 6, Q = 0.84; for (const c of cells) { c.pw = Math.ceil(c.w * c.k * Q); c.ph = Math.ceil(c.h * c.k * Q); }
const sky = new Int32Array(W / 4); let used = 0;
for (const c of [...cells].sort((a, b) => b.ph - a.ph || b.pw - a.pw)) {
  const n = Math.ceil((c.pw + pad) / 4); let bx = -1, by = 1e9;
  for (let x = 0; x + n <= sky.length; x++) { let y = 0; for (let i = 0; i < n; i++) y = Math.max(y, sky[x + i]); if (y < by) { by = y; bx = x; } }
  c.x = bx * 4 + pad / 2; c.y = by + pad / 2; for (let i = 0; i < n; i++) sky[bx + i] = by + c.ph + pad; used = Math.max(used, by + c.ph + pad);
}
console.log('magasság', used, '/', H, 'kitöltés', cells.reduce((m, c) => m + c.pw * c.ph, 0) / W / H); if (used > H) throw new Error('nem fér el');
const comp = []; for (const c of cells) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${c.pw}" height="${c.ph}" viewBox="0 0 ${c.w} ${c.h}">${c.svg}</svg>`, b = await sharp(Buffer.from(svg)).png().toBuffer();
  comp.push({ input: await sharp(b).extend({ top: 3, bottom: 3, left: 3, right: 3, extendWith: 'copy' }).toBuffer(), left: Math.round(c.x - 3), top: Math.round(c.y - 3) });
}
await sharp({ create: { width: W, height: H, channels: 4, background: '#555' } }).composite(comp).removeAlpha().webp({ quality: 92 }).toFile('public/tex/cab/atlas.webp');
const out = {}; for (const c of cells) out[c.name] = { uv: [c.x / W, 1 - (c.y + c.ph) / H, (c.x + c.pw) / W, 1 - c.y / H], w: c.w, h: c.h };
fs.writeFileSync('tools/cab/atlas.json', JSON.stringify({ cells: out, villa: VILLA, fek: FEK }, null, 1));
