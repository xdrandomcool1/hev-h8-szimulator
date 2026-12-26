// Feliratatlasz: egy darab összes táblája egyetlen textúrára kerül ('sign' anyag). Workerben OffscreenCanvasszal rajzol.
import type { MeshBuilder } from './mesh.ts';
import { FULL } from './mesh.ts';
import type { Range } from './types.ts';

export type DrawFn = (g: OffscreenCanvasRenderingContext2D, w: number, h: number) => void;
export const FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';

export class SignAtlas {
  readonly size: number; private cv: OffscreenCanvas | null; private g: OffscreenCanvasRenderingContext2D | null;
  private x = 2; private y = 2; private row = 0; private seen = new Map<string, [number, number, number, number]>(); used = false;
  constructor(size = 2048) {
    this.size = size; this.cv = typeof OffscreenCanvas === 'undefined' ? null : new OffscreenCanvas(size, size);
    this.g = this.cv?.getContext('2d') ?? null;
  }
  /** Lefoglal egy w×h pixeles részt, kirajzolja, és visszaadja az uv-téglalapot [u0,v0,u1,v1]. Azonos kulcs = közös hely. */
  draw(key: string, w: number, h: number, fn: DrawFn): [number, number, number, number] {
    const had = this.seen.get(key); if (had) return had;
    if (this.x + w + 2 > this.size) { this.x = 2; this.y += this.row + 4; this.row = 0; }
    if (this.y + h + 2 > this.size) { console.warn('feliratatlasz betelt:', key); return [0, 0, 0.01, 0.01]; }
    if (this.g) { const g = this.g; g.save(); g.translate(this.x, this.y); g.beginPath(); g.rect(-1, -1, w + 2, h + 2); g.clip(); fn(g, w, h); g.restore(); }
    const S = this.size, uv: [number, number, number, number] = [this.x / S, 1 - (this.y + h) / S, (this.x + w) / S, 1 - this.y / S];
    this.x += w + 4; this.row = Math.max(this.row, h); this.used = true; this.seen.set(key, uv); return uv;
  }
  /** Táblalap a builder aktuális keretében: közepe (x,y,z), +Z felé néz, méret méterben. ppm = pixel/méter. */
  panel(b: MeshBuilder, key: string, x: number, y: number, z: number, w: number, h: number, fn: DrawFn, o: { ppm?: number; double?: boolean; range?: Range } = {}): void {
    const ppm = o.ppm ?? 200, uv = this.draw(`${key}|${w}|${h}`, Math.max(4, Math.round(w * ppm)), Math.max(4, Math.round(h * ppm)), fn);
    b.color(1); b.use('sign', o.range ?? FULL, false);
    b.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], uv);
    if (o.double) b.quad([x + w / 2, y - h / 2, z], [x - w / 2, y - h / 2, z], [x - w / 2, y + h / 2, z], [x + w / 2, y + h / 2, z], uv);
  }
  bitmap(): ImageBitmap | undefined { return this.used && this.cv ? this.cv.transferToImageBitmap() : undefined; }
}
/** Egyszerű szöveges tábla rajzolója. */
export function textSign(text: string, o: { bg: string; fg: string; border?: string; weight?: string; align?: CanvasTextAlign; scale?: number; font?: string }): DrawFn {
  return (g, w, h) => {
    g.fillStyle = o.bg; g.fillRect(-1, -1, w + 2, h + 2);
    if (o.border) { const t = Math.max(1, h * 0.04); g.strokeStyle = o.border; g.lineWidth = t; g.strokeRect(t * 1.2, t * 1.2, w - t * 2.4, h - t * 2.4); }
    const lines = text.split('\n'), lh = (h * (o.scale ?? 0.72)) / lines.length; let fs = lh;
    g.font = `${o.weight ?? '600'} ${fs}px ${o.font ?? FONT}`;
    const mw = Math.max(...lines.map((l) => g.measureText(l).width)); if (mw > w * 0.92) fs *= (w * 0.92) / mw;
    g.font = `${o.weight ?? '600'} ${fs}px ${o.font ?? FONT}`; g.fillStyle = o.fg; g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle';
    const x = o.align === 'left' ? w * 0.04 : o.align === 'right' ? w * 0.96 : w / 2;
    lines.forEach((l, i) => g.fillText(l, x, h / 2 + (i - (lines.length - 1) / 2) * lh * 1.05));
  };
}
