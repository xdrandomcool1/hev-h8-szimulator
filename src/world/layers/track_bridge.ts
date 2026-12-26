// A vágányt hordó műtárgyak. M0 (8,98 km): fotó alapján acél tartós, világosszürke oldallapokkal, konzolos járdával (B); a többi arányaiban becsült (C).
import type { LayerInput } from '../context.ts';
import type { MeshBuilder, V3 } from '../../core/mesh.ts';
import { at3, type Line, type Plan } from './track_plan.ts';
import { frameAt, loft } from './track.ts';

type Prof = [number, number, number][];
export function buildBridges(i: LayerInput, P: Plan): void {
  const { ox, oy, oh, km0, km1 } = i.chunk, net = i.world.track, b = i.b, out = P.lines[0], inn = P.lines[1];
  const sweep = (L: Line, a: number, z: number, prof: Prof, up = 0) => { const n = Math.max(2, Math.ceil((z - a) / 5)), pts: { at(x: number, y: number): V3 }[] = [], v: number[] = []; for (let k = 0; k <= n; k++) { const s = a + ((z - a) * k) / n, p = { ...L.path.at(s), cant: 0 }; pts.push({ at: (x, y) => at3(p, x, y + up, ox, oy, oh) }); v.push(s); } loft(b, prof, pts, v); };
  /** zárt szelvény jobbról körbe: a loft a balról jobbra haladó szakaszt felfelé nézőnek veszi, ezért óramutató járásával megegyezően adjuk */
  const boxP = (x0: number, x1: number, y0: number, y1: number): Prof => [[x0, y0, x0], [x0, y1, x0 + y1 - y0], [x1, y1, x1 + y1 - y0], [x1, y0, x1 + 2 * (y1 - y0)], [x0, y0, x0]];
  for (const st of out.path.data.structures) {
    if (st.kind !== 'bridge' || st.s0 < km0! || st.s0 >= km1!) continue; const len = st.s1 - st.s0, m = (st.s0 + st.s1) / 2, c = out.path.at(m), q = inn.path.project(c.x, c.y, 30); if (!q) continue;
    const e = inn.path.at(q.s), D = (e.x - c.x) * Math.sin(c.heading) - (e.y - c.y) * Math.cos(c.heading), a = st.s0 - 0.6, z = st.s1 + 0.6, big = len > 30, steel = big || len > 18, W = big ? 3.15 : 2.75, L = -W, R = D + W, dep = big ? 1.65 : len < 12 ? 0.75 : 1.05;
    const ground = (s: number, lat: number) => { const p = out.path.at(s); return i.world.ground.heightAt(p.x + Math.sin(p.heading) * lat, p.y - Math.cos(p.heading) * lat) - p.h; };
    // pályalemez a két vágány alatt
    b.use('trk_conc', [0, 1500], true).color(0.8); sweep(out, a, z, boxP(L + 0.1, R - 0.1, -0.86, -0.5)); sweep(out, a, z, [[R - 0.1, -0.86, 0], [L + 0.1, -0.86, D + 6]]);
    // főtartók: vágányonként két gerinc, plusz a szélső oldallap
    if (steel) { b.use('trk_steel', [0, 1500], true).hex(big ? 0x8d979b : 0x5f6f68); for (const x of [L + 0.3, -0.95, 0.95, D / 2, D - 0.95, D + 0.95, R - 0.3]) { sweep(out, a, z, boxP(x - 0.02, x + 0.02, -0.86 - dep, -0.84)); sweep(out, a, z, boxP(x - 0.2, x + 0.2, -0.9 - dep, -0.86 - dep)); sweep(out, a, z, [[x + 0.2, -0.9 - dep, 0], [x - 0.2, -0.9 - dep, 0.4]]); }
      // külső főtartó látható övlemezekkel (B: M0 felüljáró fotói)
      if (big) for (const x of [L + 0.08, R - 0.08]) { b.hex(0x9aa3a6); sweep(out, a, z, boxP(x - 0.07, x + 0.07, -0.86 - dep, -0.52)); sweep(out, a, z, boxP(x - 0.22, x + 0.22, -0.58, -0.48)); sweep(out, a, z, boxP(x - 0.22, x + 0.22, -0.92 - dep, -0.82 - dep)); } }
    else { b.color(0.72); sweep(out, a, z, boxP(L + 0.25, R - 0.25, -0.86 - dep, -0.84)); sweep(out, a, z, [[R - 0.25, -0.86 - dep, 0], [L + 0.25, -0.86 - dep, D + 6]]); }
    // szélső mellvéd / szegély és a két vágány közti fedlemez
    for (const [x, s] of [[L, -1], [R, 1]]) { if (steel) { b.use('trk_steel', [0, 1500], true).hex(big ? 0xa9b1b4 : 0x6d7d75); sweep(out, a - 1.5, z + 1.5, boxP(x + s * 0.02 - 0.03, x + s * 0.02 + 0.03, -0.9, 0.02)); sweep(out, a - 1.5, z + 1.5, boxP(x - 0.17, x + 0.17, 0.02, 0.06)); } else { b.use('trk_conc', [0, 1500], true).color(0.95); sweep(out, a, z, boxP(x - 0.2, x + 0.2, -0.95, -0.12)); }
      const lat = big ? x + s * 1.05 : x + s * 0.12; if (big) { b.use('trk_conc', [0, 900], true).color(0.9); sweep(out, a - 1.5, z + 1.5, boxP(Math.min(x + s * 0.05, x + s * 1.15), Math.max(x + s * 0.05, x + s * 1.15), -0.78, -0.66)); }
      railing(i, b, out, a - 1.5, z + 1.5, lat, big ? -0.66 : steel ? 0.06 : -0.12, big ? 0x9aa3a6 : 0x3f6a50); }
    if (big) { b.use('trk_steel', [0, 900], false).hex(0xaab2b5); for (const x of [D / 2 - 0.32, D / 2 + 0.32]) sweep(out, a - 1.5, z + 1.5, boxP(x - 0.15, x + 0.15, -0.3, -0.1));
      // terelősínek a nyomtávon belül
      b.use('trk_rail', [0, 200], false).color(0.9); const g: Prof = [[-0.035, -0.14, 0.05], [-0.035, 0, 0.7], [0.035, 0, 0.9], [0.035, -0.14, 0.05]]; for (const l of [out, inn]) for (const x of [-0.5, 0.5]) { const s0 = l === out ? a - 6 : inn.path.project(out.path.at(z + 6).x, out.path.at(z + 6).y, 20)!.s, s1 = l === out ? z + 6 : inn.path.project(out.path.at(a - 6).x, out.path.at(a - 6).y, 20)!.s; const pr = g.map(([u, w, t]): [number, number, number] => [u + x, w - 0.01, t]); sweep(l, Math.min(s0, s1), Math.max(s0, s1), pr); } }
    // hídfők szárnyfallal
    for (const [s, d] of [[a, 1], [z, -1]]) { const p = out.path.at(s), mid = (L + R) / 2, bot = Math.min(ground(m, mid), ground(m, L), ground(m, R), -2.2) - 1; b.with(frameAt({ ...p, cant: 0, grade: 0 }, mid, 0, ox, oy, oh), () => { b.use('trk_conc', [0, 1500], true).color(0.92).box(0, bot, d * 0.55, R - L + 0.5, -0.86 - dep - bot, 1.3).box(0, -0.9 - dep, d * 1.0, R - L + 0.5, dep + 0.2, 0.5); for (const k of [-1, 1]) b.box(k * ((R - L) / 2 + 0.25), bot, d * 3.2, 0.45, -0.75 - bot, 5.4); }); }
    // közbenső pillérek a hosszú hidaknál, az alul átvezető utak közötti felezőkben
    const beneath = net.beneath.filter((x) => x.km > st.s0 && x.km < st.s1 && /motorway|trunk/.test(x.kind)); if (big) { const ks = beneath.length > 1 ? [(beneath[0].km + beneath[1].km) / 2] : [m]; if (len > 70) ks.push(beneath.length > 1 ? beneath[0].km - 13 : m - 20, beneath.length > 1 ? beneath[1].km + 13 : m + 20); for (const s of ks) { const p = out.path.at(s), rot = beneath.length ? beneath[0].angle - p.heading - Math.PI / 2 : 0; b.with(frameAt({ ...p, cant: 0, grade: 0 }, D / 2, 0, ox, oy, oh), () => b.at(0, 0, 0, () => { b.use('trk_conc', [0, 1500], true).color(0.9); const g = ground(s, D / 2) - 1; for (const x of [-3.1, 0, 3.1]) b.cyl([x, g, 0], [x, -1.5 - dep, 0], 0.5, 0.5, 14, false); b.box(0, -1.6 - dep, 0, R - L - 0.4, 0.7, 1.1); }, Math.abs(rot) < 0.8 ? rot : 0)); } }
    b.color(1);
  }
  // alul átvezető kis nyílások (OSM tunnel): homlokfal a terepen. A terep a vágány alatt csak ~0,75 m-t süllyed, ezért a nyílás a rézsűláb fölött, látható magasságban ül (C).
  for (const u of net.unders) {
    if (u.km < km0! || u.km >= km1!) continue; const p = out.path.at(u.km), q = inn.path.project(p.x, p.y, 30), D = q ? q.dist : 4.45, named = /patak/i.test(u.name ?? ''), w = u.kind === 'road' ? 5.2 : u.kind === 'foot' ? 3 : named ? 2.4 : 1.6, reach = D / 2 + 4.1, sx = Math.cos(u.angle), sy = Math.sin(u.angle);
    for (const side of [-1, 1] as const) {
      const x = p.x + sx * side * reach, y = p.y + sy * side * reach, g = i.world.ground.heightAt(x, y) - p.h, bot = g - 0.08, top = -0.2, wall = Math.max(named ? 0.95 : 0.62, top - bot), y0 = top - wall, openH = Math.min(u.kind === 'road' ? 1.35 : named ? 1.25 : 0.78, wall - 0.18), oy0 = y0 + 0.08, oy1 = oy0 + openH;
      const face = u.angle + (side > 0 ? Math.PI / 2 : -Math.PI / 2), hp = { ...p, x, y, heading: face, cant: 0, grade: 0 };
      b.with(frameAt(hp, 0, 0, ox, oy, oh), () => {
        b.use('trk_conc', [0, 700], true).color(0.86);
        b.box(0, y0, 0, w + 1.5, wall, 0.42);
        b.box(-(w / 2 + 0.38), y0, 0.02, 0.72, wall, 0.46).box(w / 2 + 0.38, y0, 0.02, 0.72, wall, 0.46);
        b.box(0, y0, 0.55, w + 2.6, 0.14, 1.3);
        for (const k of [-1, 1]) b.box(k * (w / 2 + 1.25), y0, 0.85, 0.32, wall + 0.08, 1.7);
        b.color(0.05).quad([-w / 2, oy0, 0.22], [w / 2, oy0, 0.22], [w / 2, oy1, 0.22], [-w / 2, oy1, 0.22]);
        b.quad([w / 2, oy0, 0.22], [-w / 2, oy0, 0.22], [-w / 2, oy1, 0.22], [w / 2, oy1, 0.22]);
        if (u.kind === 'culvert') { b.use('trk_conc', [0, 500], false).color(0.52).cyl([0, (oy0 + oy1) / 2, 0.05], [0, (oy0 + oy1) / 2, 0.55], Math.min(w, openH) * 0.38, Math.min(w, openH) * 0.38, 12, false); }
        if (u.kind !== 'culvert') { b.use('trk_steel', [0, 250], true).hex(0x3f6a50); for (const yy of [0.42, 0.88]) b.tube([[-w / 2 - 0.55, top + yy, 0.08], [w / 2 + 0.55, top + yy, 0.08]], 0.022, 5, false); for (let k = 0; k <= 3; k++) b.cyl([(-w / 2 - 0.55) + ((w + 1.1) * k) / 3, top, 0.08], [(-w / 2 - 0.55) + ((w + 1.1) * k) / 3, top + 1.05, 0.08], 0.025, 0.025, 5); }
      });
    }
    if (named) patakHid(i, P, u.km);
    b.color(1);
  }
  mavBridge(i, P);
}
/** Névvel jelölt patakhíd (B: Rákos-patak 2018, beton mellvéd + zöld korlát; hossz C, OSM-ben áteresz). */
function patakHid(i: LayerInput, P: Plan, km: number): void {
  const { ox, oy, oh } = i.chunk, b = i.b, out = P.lines[0], inn = P.lines[1], c = out.path.at(km), q = inn.path.project(c.x, c.y, 30); if (!q) return;
  const e = inn.path.at(q.s), D = (e.x - c.x) * Math.sin(c.heading) - (e.y - c.y) * Math.cos(c.heading), a = km - 5.4, z = km + 5.4, W = 2.85, L = -W, R = D + W, dep = 1.15;
  const sweep = (a0: number, z0: number, prof: [number, number, number][], up = 0) => { const n = Math.max(2, Math.ceil((z0 - a0) / 2.2)), pts: { at(x: number, y: number): V3 }[] = [], v: number[] = []; for (let k = 0; k <= n; k++) { const s = a0 + ((z0 - a0) * k) / n, p = { ...out.path.at(s), cant: 0 }; pts.push({ at: (x, y) => at3(p, x, y + up, ox, oy, oh) }); v.push(s); } loft(b, prof, pts, v); };
  const boxP = (x0: number, x1: number, y0: number, y1: number): [number, number, number][] => [[x0, y0, x0], [x0, y1, x0 + y1 - y0], [x1, y1, x1 + y1 - y0], [x1, y0, x1 + 2 * (y1 - y0)], [x0, y0, x0]];
  b.use('trk_conc', [0, 900], true).color(0.88); sweep(a, z, boxP(L + 0.08, R - 0.08, -0.86, -0.48)); sweep(a, z, [[R - 0.08, -0.86, 0], [L + 0.08, -0.86, D + 6]]);
  b.color(0.78); sweep(a, z, boxP(L + 0.2, R - 0.2, -0.86 - dep, -0.84));
  for (const [x, s] of [[L, -1], [R, 1]] as [number, number][]) {
    // B: 2018-as fotó, tömör beton mellvéd, tetején zöld csőkorlát; magasság fotóarány (C)
    b.use('trk_conc', [0, 900], true).color(0.92); sweep(a - 0.4, z + 0.4, boxP(x - 0.22, x + 0.22, -0.95, 0.78));
    railing(i, b, out, a - 0.4, z + 0.4, x + s * 0.12, 0.78, 0x3f6a50);
  }
  const ground = (s: number, lat: number) => { const p = out.path.at(s); return i.world.ground.heightAt(p.x + Math.sin(p.heading) * lat, p.y - Math.cos(p.heading) * lat) - p.h; };
  for (const [s, d] of [[a, 1], [z, -1]] as [number, number][]) { const p = out.path.at(s), mid = (L + R) / 2, bot = Math.min(ground(km, mid), ground(km, L), ground(km, R), -1.8) - 0.4; b.with(frameAt({ ...p, cant: 0, grade: 0 }, mid, 0, ox, oy, oh), () => { b.use('trk_conc', [0, 900], true).color(0.9).box(0, bot, d * 0.45, R - L + 0.4, -0.86 - dep - bot, 1.05); }); }
  b.color(1);
}
function railing(i: LayerInput, b: MeshBuilder, L: Line, a: number, z: number, lat: number, up: number, col: number): void {
  const { ox, oy, oh } = i.chunk, n = Math.max(2, Math.round((z - a) / 2)), pt = (s: number, h: number) => at3({ ...L.path.at(s), cant: 0 }, lat, up + h, ox, oy, oh); b.use('trk_steel', [0, 350], true).hex(col);
  for (const h of [0.38, 0.72, 1.08]) b.tube(Array.from({ length: n + 1 }, (_, k) => pt(a + ((z - a) * k) / n, h)), h > 1 ? 0.03 : 0.02, 5, false); for (let k = 0; k <= n; k++) { const s = a + ((z - a) * k) / n; b.cyl(pt(s, 0), pt(s, 1.08), 0.028, 0.028, 5, false); }
}
/** A MÁV-vonal rácsos acélhídja a HÉV és a Kerepesi út fölött (B: „Rákosfalva és Nagyicce között” fotók: barna, szegecselt, alsópályás rácsos tartó). */
function mavBridge(i: LayerInput, P: Plan): void {
  const { ox, oy, oh, km0, km1 } = i.chunk, b = i.b, net = i.world.track; if (1481 < km0! || 1481 >= km1!) return;
  for (const L of P.lines) {
    if (L.kind !== 'mav') continue; const c = net.out.at(1481), q = L.path.project(c.x, c.y, 8); if (!q) continue; const w = [108733371, 156522822].map((id) => i.world.osm.way(id)).find((e) => e && L.data!.osm.includes(e.i)); if (!w) continue;
    const e0 = L.path.project(w.p[0], w.p[1], 6)!.s, e1 = L.path.project(w.p[w.p.length - 2], w.p[w.p.length - 1], 6)!.s, a = Math.min(e0, e1), z = Math.max(e0, e1), len = z - a, n = Math.max(6, Math.round(len / 4.6)), H = 3.7, bot = -1.25, X = 2.35, pt = (s: number, lat: number, up: number) => at3({ ...L.path.at(s), cant: 0 }, lat, up, ox, oy, oh), rust = 0x5b4034, bar = (p: V3, r: V3, t = 0.13) => b.sweep([[-t, -t], [t, -t], [t, t], [-t, t]], [p, r], { caps: false });
    b.use('trk_steel', [0, 1500], true).hex(rust);
    for (const s of [-1, 1]) { bar(pt(a, s * X, bot), pt(z, s * X, bot), 0.2); bar(pt(a + len / n, s * X, bot + H), pt(z - len / n, s * X, bot + H), 0.18); for (let k = 0; k < n; k++) { const p = a + (len * k) / n, r = a + (len * (k + 1)) / n, dn = k % 2 === 0; bar(pt(p, s * X, dn ? bot : bot + H), pt(r, s * X, dn ? bot + H : bot), 0.12); if (k && k < n) bar(pt(p, s * X, bot), pt(p, s * X, bot + H), 0.07); } }
    for (let k = 0; k <= n; k++) bar(pt(a + (len * k) / n, -X, bot), pt(a + (len * k) / n, X, bot), 0.16); for (const s of [-0.75, 0.75]) bar(pt(a, s, -0.55), pt(z, s, -0.55), 0.14); for (let k = 2; k < n - 1; k += 2) bar(pt(a + (len * k) / n, -X, bot + H), pt(a + (len * k) / n, X, bot + H), 0.08);
    b.quad(pt(a, -1.6, -0.42), pt(a, 1.6, -0.42), pt(z, 1.6, -0.42), pt(z, -1.6, -0.42)); b.quad(pt(a, 1.6, -0.45), pt(a, -1.6, -0.45), pt(z, -1.6, -0.45), pt(z, 1.6, -0.45));
    for (const [s, d] of [[a, -1], [z, 1]]) { const p = L.path.at(s), g = i.world.ground.heightAt(net.out.at(1481).x, net.out.at(1481).y) - p.h - 0.6; b.with(frameAt({ ...p, cant: 0, grade: 0 }, 0, 0, ox, oy, oh), () => b.use('trk_conc', [0, 1500], true).color(0.62).box(0, g, -d * 1.1, 6.2, bot - 0.2 - g, 2.6).box(0, bot - 0.2, -d * 2.0, 6.2, 0.8, 0.8)); b.use('trk_steel', [0, 1500], true).hex(rust); }
    b.color(1);
  }
}
