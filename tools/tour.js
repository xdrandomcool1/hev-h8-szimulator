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
    const v = views[i]; H.setTrackCam(v); g.tick(0); for (let k = 0; k < 80; k++) { await new Promise((r) => setTimeout(r, 90)); g.tick(0); if (k > 3 && H.settled) break; } g.tick(0);
    const s = g.view.renderer.domElement, ar = w / h, sw = Math.min(s.width, s.height * ar), sh = sw / ar, X = (i % cols) * w, Y = Math.floor(i / cols) * h; x.drawImage(s, (s.width - sw) / 2, (s.height - sh) / 2, sw, sh, X, Y, w - 3, h - 3);
    const n = v.n ?? `km ${(v.km / 1000).toFixed(2)}`; x.font = '16px Helvetica'; x.fillStyle = '#000a'; x.fillRect(X, Y, x.measureText(n).width + 12, 24); x.fillStyle = '#fff'; x.fillText(n, X + 6, Y + 17);
  }
  document.body.append(c); return 'kész';
}
/** egy nézet: név, km, oldaltávolság, magasság → cél km, oldaltávolság, magasság */
export const v = (n, km, d, up, tkm, td, tup, fov = 60) => ({ n, km, d, up, tkm, td, tup, fov });
/** épület a vonal felől: km, oldaltávolság; a kamera a vágány és az épület között áll */
export const house = (n, km, d, back = 55, up = 9) => { const k = Math.abs(d) > 90 ? Math.abs(d) - 75 : 4; return { n, km: km - back, d: Math.sign(d) * k, up, tkm: km, td: d, tup: 5, fov: 58 }; };
