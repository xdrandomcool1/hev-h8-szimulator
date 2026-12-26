// Repedésmentes négyfa-háló: a cellaméret a hely TISZTA függvénye, ezért a szomszéd darab ugyanazt a peremet állítja elő.
export interface QuadOut { /** új csúcs, visszaadja az indexét */ vert(x: number, y: number): number; tri(a: number, b: number, c: number): void }
/** split(cx, cy, s): fel kell-e bontani a (cx, cy) közepű, s méretű cellát; root: a legnagyobb cella mérete (x0, y0 ennek többszöröse) */
export function quadMesh(x0: number, y0: number, size: number, root: number, min: number, split: (cx: number, cy: number, s: number) => boolean, o: QuadOut, skip?: (cx: number, cy: number, s: number) => boolean, border?: (a: number, b: number) => void): void {
  const ids = new Map<number, number>(), q = min / 2, memo = new Map<number, boolean>();
  const id = (x: number, y: number): number => { const k = Math.round((x - x0) / q) * 262144 + Math.round((y - y0) / q); let v = ids.get(k); if (v === undefined) ids.set(k, (v = o.vert(x, y))); return v; };
  const sp = (cx: number, cy: number, s: number): boolean => { if (s <= min * 1.001) return false; const k = (Math.round((cx - x0) / q) + 65536) * 1048576 + Math.round((cy - y0) / q) + 65536; let v = memo.get(k); if (v === undefined) memo.set(k, (v = split(cx, cy, s))); return v; };
  /** a pontot tartalmazó levélcella mérete */
  const leaf = (x: number, y: number): number => { let s = root, cx = (Math.floor(x / s) + 0.5) * s, cy = (Math.floor(y / s) + 0.5) * s; while (sp(cx, cy, s)) { s /= 2; cx += x > cx ? s / 2 : -s / 2; cy += y > cy ? s / 2 : -s / 2; } return s; };
  // él a→b, a külső oldal irányvektora (nx, ny): a szomszéd finomabb osztópontjai
  const edge = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number, L: number, out: number[]): void => { const mx = (ax + bx) / 2, my = (ay + by) / 2, e = min * 0.01; if (leaf(mx + nx * e + (ax - bx) * 0.01, my + ny * e + (ay - by) * 0.01) < L * 0.99 || leaf(mx + nx * e - (ax - bx) * 0.01, my + ny * e - (ay - by) * 0.01) < L * 0.99) { edge(ax, ay, mx, my, nx, ny, L / 2, out); out.push(id(mx, my)); edge(mx, my, bx, by, nx, ny, L / 2, out); } };
  const cell = (x: number, y: number, s: number): void => {
    const cx = x + s / 2, cy = y + s / 2; if (skip?.(cx, cy, s)) return;
    if (sp(cx, cy, s)) { const h = s / 2; cell(x, y, h); cell(x + h, y, h); cell(x, y + h, h); cell(x + h, y + h, h); return; }
    const r: number[] = [], sides: [number, number][] = [], X = x + s, Y = y + s, a = id(x, y), b = id(X, y), c = id(X, Y), d = id(x, Y);
    r.push(a); edge(x, y, X, y, 0, -1, s, r); sides.push([0, r.length]); r.push(b); edge(X, y, X, Y, 1, 0, s, r); sides.push([sides[0][1], r.length]); r.push(c); edge(X, Y, x, Y, 0, 1, s, r); sides.push([sides[1][1], r.length]); r.push(d); edge(x, Y, x, y, -1, 0, s, r); sides.push([sides[2][1], r.length]);
    if (r.length === 4) { if ((Math.round(x / s) + Math.round(y / s)) & 1) { o.tri(a, b, c); o.tri(a, c, d); } else { o.tri(a, b, d); o.tri(b, c, d); } }
    else { const m = id(cx, cy); for (let i = 0; i < r.length; i++) o.tri(m, r[i], r[(i + 1) % r.length]); }
    if (border) { const on = [y === y0, X === x0 + size, Y === y0 + size, x === x0]; sides.forEach(([i0, i1], k) => { if (on[k]) for (let i = i0; i < i1; i++) border(r[i], r[(i + 1) % r.length]); }); }
  };
  for (let y = y0; y < y0 + size - 1e-6; y += root) for (let x = x0; x < x0 + size - 1e-6; x += root) cell(x, y, root);
}
