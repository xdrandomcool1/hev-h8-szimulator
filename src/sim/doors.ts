// Ajtók: csak állva, a peron felőli oldalon. doorL/doorR a MENETIRÁNY szerinti bal/jobb.
import type { StationData } from '../core/types.ts';
import type { TrackId } from '../core/types.ts';

export function platformSide(st: StationData, dir: TrackId): 'left' | 'right' {
  // Cinkota: a kifelé vonat a 4. peronnál (balra) áll meg, a hozzá közelebbi OSM-él már a befelé vonat peronja
  if (st.index === 7) return dir === 'out' ? 'left' : 'right';
  const key = dir === 'out' ? 'outbound' : 'inbound';
  let best: { side: 'left' | 'right'; edge: number } | null = null;
  for (const p of st.platforms) {
    const s = p[key] ?? (dir === 'out' ? p.out : p.in);
    if (!s) continue;
    if (!best || s.edgeOffset < best.edge) best = { side: s.side, edge: s.edgeOffset };
  }
  if (best) return best.side;
  // Örs: a megépített középperon (B, fotók) kifelé balra, befelé jobbra esik; mindkét irány ugyanoda áll be.
  if (st.index === 0) return dir === 'out' ? 'left' : 'right';
  if (st.index === 19) return dir === 'out' ? 'left' : 'right';
  return 'left';
}

export function nearStop(s: number, stopS: number, window = 45): boolean {
  return Math.abs(s - stopS) <= window;
}
