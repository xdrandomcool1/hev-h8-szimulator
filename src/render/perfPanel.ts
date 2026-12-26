// F3-as mérőpanel. A játék köti be: const p = new PerfPanel(view); F3 → p.toggle(); minden képkocka végén p.update().
import type { WorldView } from './view.ts';
const N = 240;
export class PerfPanel {
  readonly root = document.createElement('div'); visible = false; private cv = document.createElement('canvas'); private tx = document.createElement('pre'); private ft = new Float32Array(N); private i = 0; private last = 0; private shown = 0; private view: WorldView;
  constructor(view: WorldView, parent: HTMLElement = document.body) {
    this.view = view; this.root.style.cssText = 'position:fixed;right:8px;top:8px;width:340px;padding:8px;background:#0b1014e0;color:#dfe8e4;font:11px/1.4 ui-monospace,Menlo,monospace;border-radius:6px;pointer-events:none;display:none;z-index:50'; this.tx.style.cssText = 'margin:6px 0 0;white-space:pre-wrap;font:inherit'; this.cv.width = N * 2; this.cv.height = 100; this.cv.style.cssText = 'width:100%;height:50px;display:block'; this.root.append(this.cv, this.tx); parent.append(this.root);
  }
  toggle(on = !this.visible): void { this.visible = on; this.root.style.display = on ? 'block' : 'none'; }
  update(): void {
    const n = performance.now(); if (this.last) { this.ft[this.i] = n - this.last; this.i = (this.i + 1) % N; } this.last = n; if (!this.visible || n - this.shown < 250) return; this.shown = n;
    const v = this.view, s = v.stats(), a = Array.from(this.ft).filter((x) => x > 0).sort((x, y) => x - y), q = (p: number) => a[Math.min(a.length - 1, Math.floor(a.length * p))] ?? 0, g = this.cv.getContext('2d')!; g.clearRect(0, 0, N * 2, 100);
    for (let k = 0; k < N; k++) { const t = this.ft[(this.i + k) % N], h = Math.min(100, t * 3); g.fillStyle = t > 25 ? '#ff6a5a' : t > 17.5 ? '#ffc24a' : '#5fd08c'; g.fillRect(k * 2, 100 - h, 2, h); } g.fillStyle = '#ffffff70'; g.fillRect(0, 50, N * 2, 1); // 16,7 ms
    const l = [...v.streamer.layerMs].sort((x, y) => y[1].sum - x[1].sum).slice(0, 9).map(([k, m]) => `  ${k.padEnd(14)} átl ${(m.sum / m.n).toFixed(0).padStart(4)}  max ${m.max.toFixed(0).padStart(4)}`);
    this.tx.textContent = `FPS ${s.fps.toFixed(0)}   medián ${q(0.5).toFixed(1)}  p95 ${q(0.95).toFixed(1)}  p99 ${q(0.99).toFixed(1)} ms\nCPU ${s.cpuMs.toFixed(1)} (vágás ${s.cullMs.toFixed(2)}, feltöltés ${s.uploadMs.toFixed(1)})  GPU ${s.gpuMs < 0 ? 'n. a.' : s.gpuMs.toFixed(1)} ms\nhívás ${s.calls} (${s.draws} futam)  háromszög ${(s.triangles / 1e6).toFixed(2)} M (árnyék ${(s.shadowTriangles / 1e6).toFixed(2)})\ndarab ${s.chunksLoaded} betöltve, ${s.chunksPending} várakozik\nGPU-memória ~${s.gpuMB.toFixed(0)} MB (becslés)  JS ${s.heapMB.toFixed(0)} MB\ngeometria ${s.geometries}  textúra ${s.textures}  shader ${s.programs}  minőség ${v.quality.name}\nworkeridő rétegenként, ms:\n${l.join('\n')}`;
  }
  dispose(): void { this.root.remove(); }
}
