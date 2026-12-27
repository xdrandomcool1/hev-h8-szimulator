// Bejáró: több nézőpont egy lapon, a futó játékból (fejlesztői szerver). Használat a böngészőkonzolban:
//   const t = await import('/tools/tour.js'); await t.tour(t.along(250, 4250, 500));
// A kész lap a képernyőre kerül (#lap); t.close() leveszi.
export const ready = async () => { for (let i = 0; i < 900 && !window.__hev; i++) await new Promise((r) => setTimeout(r, 100)); return window.__hev; };
/** nézetek a vonal mentén, a két vágány közül előre nézve */
export const along = (a, b, step, o = {}) => { const r = []; for (let k = a; k <= b; k += step) r.push({ km: k, d: -2.2, up: 5.2, tkm: k + 60, td: -2.2, tup: 2.4, fov: 68, ...o }); return r; };
export const close = () => document.getElementById('lap')?.remove();
export async function tour(views, cols = 3) {
  const H = await ready(), g = H.game; close(); g.hudOn = false; g.frozen = true; const W = 1440, h0 = 900, c = document.createElement('canvas'); c.width = W; c.height = h0; c.id = 'lap'; c.style.cssText = 'position:fixed;inset:0;z-index:99;width:100vw;height:100vh;background:#222';
  const x = c.getContext('2d'), rows = Math.ceil(views.length / cols), w = W / cols, h = h0 / rows;
  for (let i = 0; i < views.length; i++) {
    const v = views[i]; if (v.free) H.setFree(v.free); else H.setTrackCam(v); g.tick(0); for (let k = 0; k < 80; k++) { await new Promise((r) => setTimeout(r, 90)); g.tick(0); if (k > 3 && H.settled) break; } g.tick(0);
    const s = g.view.renderer.domElement, ar = w / h, sw = Math.min(s.width, s.height * ar), sh = sw / ar, X = (i % cols) * w, Y = Math.floor(i / cols) * h; x.drawImage(s, (s.width - sw) / 2, (s.height - sh) / 2, sw, sh, X, Y, w - 3, h - 3);
    const n = v.n ?? `km ${(v.km / 1000).toFixed(2)}`; x.font = '16px Helvetica'; x.fillStyle = '#000a'; x.fillRect(X, Y, x.measureText(n).width + 12, 24); x.fillStyle = '#fff'; x.fillText(n, X + 6, Y + 17);
  }
  document.body.append(c); return 'kész';
}
/** egy nézet: név, km, oldaltávolság, magasság → cél km, oldaltávolság, magasság */
export const v = (n, km, d, up, tkm, td, tup, fov = 60) => ({ n, km, d, up, tkm, td, tup, fov });
/** épület a vonal felől: km, oldaltávolság; a kamera a vágány és az épület között áll */
export const house = (n, km, d, back = 55, up = 9) => { const k = Math.abs(d) > 90 ? Math.abs(d) - 75 : 4; return { n, km: km - back, d: Math.sign(d) * k, up, tkm: km, td: d, tup: 5, fov: 58 }; };
/** épület OSM-azonosító szerint: a vágány felől (vagy a megadott irányszögből) nézve */
let osm = null;
export async function lm(ids, o = {}) {
  osm ??= await fetch('/data/osm.json').then((r) => r.json()); const H = await ready(), net = H.game.data.net, out = [];
  for (const q of ids) { const id = q[0] ?? q, a = q[1], k = q[2] ?? 1.15, way = osm.ways.find((w) => w.i === id)?.p ?? osm.areas.find((w) => w.i === id)?.o[0]; if (!way) continue; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < way.length; i += 2) { x0 = Math.min(x0, way[i]); x1 = Math.max(x1, way[i]); y0 = Math.min(y0, way[i + 1]); y1 = Math.max(y1, way[i + 1]); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2, p = net.out.project(cx, cy, 900), t = net.out.at(p.s), g = a === undefined ? Math.atan2(t.y - cy, t.x - cx) : (a * Math.PI) / 180, d = R * k + 14, x = cx + Math.cos(g) * d, y = cy + Math.sin(g) * d, h = H.game.data.ground.heightAt(cx, cy); out.push({ n: String(q[3] ?? id), free: { x, y, h: Math.max(H.game.data.ground.heightAt(x, y), h) + (o.up ?? 9), tx: cx, ty: cy, th: h + 6, fov: o.fov ?? 55 } }); }
  return out;
}
/** mozgó autók típusonként közelről: await t.tour(await t.cars(800)) */
export async function cars(km = 800, kinds = ['hatch', 'sedan', 'wagon', 'suv', 'van', 'truck', 'bus']) {
  const H = await ready(), g = H.game, out = []; H.setTrackCam({ km, d: 12, up: 3, tkm: km + 30, td: 12, tup: 1, fov: 50 }); g.frozen = true; let grp = null;
  for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 50)); g.tick(0.05); g.view.scene.traverse((o) => { if (o.userData?.near && o.userData?.far) grp = o; }); if (grp && i > 20 && grp.userData.far.sedan.body.count + grp.userData.near.sedan.body.count) break; }
  kinds.forEach((k, i) => { for (const set of [grp.userData.near, grp.userData.far]) { const m = set[k].body, a = m.instanceMatrix.array; if (!m.count) continue; const x = a[12] + grp.position.x, h = a[13] + grp.position.y, y = -(a[14] + grp.position.z), hx = -a[8], hy = a[10], D = k === 'bus' ? 11 : k === 'truck' ? 8.5 : k === 'van' ? 6 : 4.6, sg = i % 2 ? 1 : -1, fb = i === 1 || i === 4 ? -1 : 1; out.push({ n: k, free: { x: x + hx * D * 0.8 * fb + hy * D * 0.62 * sg, y: y + hy * D * 0.8 * fb - hx * D * 0.62 * sg, h: h + D * 0.27, tx: x, ty: y, th: h + D * 0.13, fov: 46 } }); return; } });
  return out;
}
/** Fülkenézet-csíkok az épületek OSM-azonosítójával, a végigutazós videóval való összevetéshez: await t.strips([2720, 2785, ...]) */
let nearList = null;
export async function strips(kms, cols = 2, reach = 46) {
  osm ??= await fetch('/data/osm.json').then((r) => r.json()); const H = await ready(), g = H.game, net = g.data.net, all = [...osm.ways, ...osm.areas], by = new Map(all.map((w) => [w.i, w.p ?? w.o[0]]));
  nearList ??= all.filter((w) => w.t.building).flatMap((w) => { const r = by.get(w.i); let A = 0, x = 0, y = 0, n = 0, m = 999; for (let i = 0; i < r.length - 2; i += 2) { A += r[i] * r[i + 3] - r[i + 2] * r[i + 1]; x += r[i]; y += r[i + 1]; n++; } const p = net.out.project(x / n, y / n, 130); if (!p) return []; for (let i = 0; i < r.length; i += 2) m = Math.min(m, net.out.project(r[i], r[i + 1], 200)?.dist ?? 999); return [{ id: w.i, km: p.s, d: p.d, m, A: Math.abs(A) / 2 }]; }); close(); g.hudOn = false; g.frozen = true; const W = 1440, h0 = 900, c = document.createElement('canvas'); c.width = W; c.height = h0; c.id = 'lap'; c.style.cssText = 'position:fixed;inset:0;z-index:99;width:100vw;height:100vh;background:#222'; const x = c.getContext('2d'), w = W / cols, h = Math.min(170, h0 / Math.ceil(kms.length / cols));
  for (let i = 0; i < kms.length; i++) {
    const km = kms[i], fov = 52, X = (i % cols) * w, Y = Math.floor(i / cols) * (h0 / Math.ceil(kms.length / cols)); H.setTrackCam({ km, d: 0.6, up: 2.5, tkm: km + 80, td: 0.6, tup: 2.4, fov }); g.tick(0); for (let k = 0; k < 60; k++) { await new Promise((r) => setTimeout(r, 90)); g.tick(0); if (k > 3 && H.settled) break; } g.tick(0);
    const s = g.view.renderer.domElement, cam = g.view.camera, sw = s.width, sh = (sw * 9) / 16, y0 = (s.height - sh) / 2, cy = y0 + sh * 0.2, ch = sh * 0.42; x.drawImage(s, 0, cy, sw, ch, X, Y, w - 2, ((w - 2) * ch) / sw);
    for (const q of nearList) { if (q.km < km + 8 || q.km > km + 130 || q.m > reach || q.A < 60) continue; const r = by.get(q.id); if (!r) continue; let best = null; for (let k = 0; k < r.length - 2; k += 2) { const px = r[k], py = r[k + 1], v = cam.position.clone().set(px, g.data.ground.heightAt(px, py) + 3, -py); if (g.view.root) v.add(g.view.root.position); v.project(cam); if (v.z > 1 || Math.abs(v.x) > 1.1) continue; if (!best) best = { x0: v.x, x1: v.x, y: v.y }; best.x0 = Math.min(best.x0, v.x); best.x1 = Math.max(best.x1, v.x); best.y = v.y; }
      if (!best) continue; const u = ((best.x0 + best.x1) / 4 + 0.5) * (w - 2), t = ((0.5 - best.y / 2) * s.height - cy) * ((w - 2) / sw); x.font = '11px Helvetica'; const n = String(q.id).slice(-6); x.fillStyle = '#ffeb3bcc'; x.fillRect(X + u - 19, Y + t - 9, 38, 11); x.fillStyle = '#000'; x.fillText(n, X + u - 18, Y + t); }
    x.fillStyle = '#000a'; x.fillRect(X, Y, 50, 16); x.fillStyle = '#fff'; x.font = '13px Helvetica'; x.fillText((km / 1000).toFixed(3), X + 4, Y + 12);
  }
  document.body.append(c); return 'kész';
}
