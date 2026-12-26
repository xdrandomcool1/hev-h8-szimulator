// A környezet közös textúratömbje (utak, épületek, berendezés): rétegnév → sorszám, csempeméret, ablakkeret.
// A képet a tools/tex/env_array.ts rajzolja ugyanebből a listából. three-t nem használ (a szkript is importálja).
export interface TexDef { /** egy csempe mérete méterben (szélesség, magasság) */ w: number; h: number; /** a mélyíthető nyílás a csempén belül, 0..1 (x0, y0, x1, y1), y felfelé */ hole?: [number, number, number, number]; /** ablak: éjjel világíthat */ lit?: boolean }
const T = (w: number, h = w, hole?: [number, number, number, number]): TexDef => ({ w, h, hole, lit: !!hole });
export const TEX = {
  // homlokzat: egy csempe = egy ablaktengely × egy szint
  plaster: T(3, 2.9), win2: T(3, 2.9, [0.27, 0.32, 0.73, 0.8]), win3: T(3, 2.9, [0.16, 0.32, 0.84, 0.8]), winS: T(3, 2.9, [0.39, 0.52, 0.61, 0.8]), winShut: T(3, 2.9, [0.27, 0.32, 0.73, 0.8]), winOld: T(3, 2.9, [0.31, 0.26, 0.69, 0.84]),
  door: T(3, 2.9, [0.33, 0, 0.67, 0.74]), garage: T(3, 2.9, [0.09, 0, 0.91, 0.8]),
  balcony: T(3, 2.9, [0.14, 0.02, 0.86, 0.8]), panelWin: T(3, 2.8, [0.18, 0.32, 0.82, 0.82]), panelLog: T(3, 2.8, [0.05, 0.03, 0.95, 0.94]), panelBlank: T(3, 2.8), panelSmall: T(3, 2.8, [0.36, 0.42, 0.64, 0.8]),
  shop: T(3, 3.2, [0.04, 0.12, 0.96, 0.84]), ribbon: T(3, 3.2, [0, 0.34, 1, 0.82]), clad: T(3, 3), brick: T(2, 2), brickWin: T(3, 3.6, [0.24, 0.24, 0.76, 0.84]),
  concrete: T(4), hiWin: T(3, 3, [0, 0.35, 1, 0.75]), gate: T(4, 4.2, [0.06, 0, 0.94, 0.92]), church: T(3, 5, [0.36, 0.22, 0.64, 0.86]), curtain: T(3, 3.2, [0.02, 0.03, 0.98, 0.97]), wood: T(2), plinth: T(2, 1),
  // tető
  tile: T(2), shingle: T(2), slate: T(2), corr: T(2), flatRoof: T(4), seam: T(2.5),
  // utak
  asphalt: T(4), asphaltOld: T(4), paver: T(2), sett: T(2), slabs: T(4), gravel: T(4), dirt: T(4), redPath: T(4), clay: T(4), turf: T(4),
  // egyebek
  paint: T(1), glass: T(2), woodPole: T(1, 4), metal: T(1), hedge: T(2), dark: T(1), sand: T(4), ballast: T(2), graffiti: T(6, 3), car: T(1),
} satisfies Record<string, TexDef>;
export type TexName = keyof typeof TEX;
export const TEX_NAMES = Object.keys(TEX) as TexName[], TEX_COLS = 8, TEX_ROWS = 8;
export const TEX_ID = Object.fromEntries(TEX_NAMES.map((k, i) => [k, i])) as Record<TexName, number>;
/** a réteg sorszáma az UV egész részében: u = (id % 8) · 256 + csempe, v = ⌊id / 8⌋ · 256 + csempe */
export const UV_STRIDE = 256;
export const uvBase = (k: TexName): [number, number] => [(TEX_ID[k] % 8) * UV_STRIDE, Math.floor(TEX_ID[k] / 8) * UV_STRIDE];
