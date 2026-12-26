// A fülke két élő kijelzője egy 512×256-os vásznon: digitális sebességkijelző (0..208 × 0..256) és az utastájékoztató LCD-je (216..512 × 172..256).
// Csak akkor rajzol és tölt fel, ha a kiírt szöveg változik.
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import type { Indicators } from '../sim/contract.ts';

export class CabDisplay {
  readonly texture: CanvasTexture; private g: CanvasRenderingContext2D; private last = ''; redraws = 0; private scroll = 0; private t = 0;
  constructor() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; this.g = c.getContext('2d')!; this.texture = new CanvasTexture(c); this.texture.colorSpace = SRGBColorSpace; this.texture.generateMipmaps = false; this.texture.minFilter = LinearFilter;
  }
  update(i: Indicators, dt: number, on: boolean): void {
    this.t += dt; if (this.t > 0.35) { this.t = 0; this.scroll++; }
    const v = Math.round(Math.abs(i.speedKmh)), clock = (i.clock || '').slice(0, 5), l1 = i.display || i.nextStop || 'HÉV', w = 16, l2 = i.display && i.nextStop ? i.nextStop : '';
    const fit = (s: string): string => (s.length <= w ? s : (s + '   ' + s).slice(this.scroll % (s.length + 3)).slice(0, w));
    const key = on ? [v, clock, i.speedLimitKmh, fit(l1), fit(l2)].join('|') : 'ki'; if (key === this.last) return; this.last = key; this.redraws++;
    const g = this.g; g.fillStyle = '#070a07'; g.fillRect(0, 0, 512, 256); 
    if (on) {
      g.fillStyle = '#0d150c'; g.fillRect(0, 0, 208, 256); g.textAlign = 'right'; g.fillStyle = '#10210f'; g.font = 'bold 138px Menlo, monospace'; g.fillText('88', 192, 138); g.fillStyle = '#8df36a'; g.shadowColor = '#5fd040'; g.shadowBlur = 10; g.fillText(String(v), 192, 138); g.shadowBlur = 0;
      g.font = '24px Menlo, monospace'; g.fillStyle = '#5fae48'; g.fillText('km/h', 192, 172); g.textAlign = 'left'; g.fillText(clock, 14, 236); g.textAlign = 'right'; g.fillStyle = '#c9a23c'; g.fillText(i.speedLimitKmh ? `max ${Math.round(i.speedLimitKmh)}` : '', 196, 236);
      g.fillStyle = '#6f8a2c'; g.fillRect(216, 172, 296, 84); g.fillStyle = '#141b06'; g.textAlign = 'left'; g.font = 'bold 29px Menlo, monospace'; g.fillText(fit(l1), 223, 206); g.fillText(fit(l2), 223, 243);
    }
    this.texture.needsUpdate = true;
  }
}
