/// <reference lib="webworker" />
import { computeSky } from './atmosphere.ts';
self.onmessage = (e: MessageEvent) => { const t = performance.now(), r = computeSky(e.data); self.postMessage({ r, ms: performance.now() - t }, [r.lut.buffer as ArrayBuffer]); };
