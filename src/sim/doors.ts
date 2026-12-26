// Ajtók: csak állva, a peron felőli oldalon. doorL/doorR a MENETIRÁNY szerinti bal/jobb.
import type { StationData } from '../core/types.ts';
import type { TrackId } from '../core/types.ts';

export function platformSide(st: StationData, dir: TrackId): 'left' | 'right' {
  const key = dir === 'out' ? 'outbound' : 'inbound';
  let best: { side: 'left' | 'right'; edge: number } | null = null;
  for (const p of st.platforms) {
    const s = p[key] ?? (dir === 'out' ? p.out : p.in);
    if (!s) continue;
    if (!best || s.edgeOffset < best.edge) best = { side: s.side, edge: s.edgeOffset };
  }
  if (best) return best.side;
  // Örs: középperon. C: kifelé a peron jobbra, befelé balra esik a szigetperon miatt.
  if (st.index === 0) return dir === 'out' ? 'right' : 'left';
  if (st.index === 19) return dir === 'out' ? 'left' : 'right';
  return 'left';
}

export function nearStop(s: number, stopS: number, window = 45): boolean {
  return Math.abs(s - stopS) <= window;
}
