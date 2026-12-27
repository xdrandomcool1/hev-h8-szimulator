// Játékvezérlő (szabványos kiosztás): a kar, az ajtó, a kürt és a kamera kézre esik; a jobb hüvelykujj körbenéz.
export type PadAction = 'up' | 'down' | 'neutral' | 'doors' | 'reverse' | 'camera' | 'menu' | 'map';
const MAP: Record<number, PadAction> = { 7: 'up', 12: 'up', 6: 'down', 13: 'down', 1: 'neutral', 0: 'doors', 4: 'reverse', 3: 'camera', 9: 'menu', 8: 'map' }, HORN = 2;
export const PAD_HELP: { key: string; what: string }[] = [
  { key: 'RT vagy ▲', what: 'Gáz: a kar egy fokkal előre' }, { key: 'LT vagy ▼', what: 'Fék: a kar egy fokkal hátra' }, { key: 'B / ○', what: 'Gurulás' }, { key: 'A / ✕', what: 'Ajtók' }, { key: 'X / □', what: 'Kürt' },
  { key: 'Y / △', what: 'Következő kamera' }, { key: 'LB', what: 'Tolatás be/ki' }, { key: 'Jobb kar', what: 'Körbenézés' }, { key: 'Start / Select', what: 'Menü / térkép' }];
export class Pad {
  private was = new Set<number>(); private horn = false;
  /** minden képkockában hívandó; gombonként csak a lenyomás pillanata számít */
  poll(on: (a: PadAction) => void, horn: (v: boolean) => void, look: (dx: number, dy: number) => void): void {
    const p = typeof navigator === 'undefined' || !navigator.getGamepads ? null : [...navigator.getGamepads()].find((q) => q?.connected && q.mapping === 'standard'); if (!p) { if (this.horn) horn((this.horn = false)); this.was.clear(); return; }
    p.buttons.forEach((b, i) => { const down = b.value > 0.5; if (down && !this.was.has(i)) { this.was.add(i); if (MAP[i]) on(MAP[i]); } else if (!down) this.was.delete(i); });
    const h = (p.buttons[HORN]?.value ?? 0) > 0.5; if (h !== this.horn) horn((this.horn = h));
    const ax = (v = 0) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86), x = ax(p.axes[2]), y = ax(p.axes[3]); if (x || y) look(-x * 14, -y * 10);
  }
}
