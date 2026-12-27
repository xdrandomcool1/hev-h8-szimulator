// Félbehagyott menet mentése és folytatása. Ellenőrzőpont: az utoljára kiszolgált megálló; onnan, ugyanazzal az órával és pontszámmal lehet továbbmenni.
import type { StartOptions } from '../sim/contract.ts';
import type { ServiceState } from './service.ts';
import type { Prefs } from './ui.ts';

export interface SavedRun { v: 1; /** mentés ideje, ms */ at: number; /** a folytatás kezdőállapota: station = az utolsó kiszolgált megálló, timeOfDay = az akkori idő */ o: StartOptions; service: ServiceState; drive: Prefs['drive']; weather: Prefs['weather'] }
const KEY = 'hev-h8-menet', COUNT = 20;
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Sérült, régi vagy lejárt mentésből null lesz, sosem hibás állapot. */
export function parseRun(text: string | null): SavedRun | null {
  if (!text) return null;
  try {
    const r = JSON.parse(text) as SavedRun, o = r?.o, s = r?.service; if (r?.v !== 1 || !o || !s) return null;
    if ((o.dir !== 'out' && o.dir !== 'in') || !Number.isInteger(o.station) || o.station < 0 || o.station >= COUNT || (o.units !== 1 && o.units !== 2) || !num(o.timeOfDay) || !['weekday', 'saturday', 'sunday'].includes(o.day)) return null;
    if (o.station === (o.dir === 'out' ? COUNT - 1 : 0)) return null; // végállomásról nincs hová folytatni
    if (![s.score, s.onboard, s.overSeconds, s.jerks, s.served, s.emergency, s.t0, s.origin].every(num) || !Array.isArray(s.stops) || s.stops.some((q) => ![q.station, q.miss, q.delay, q.on, q.off, q.points].every(num) || q.station < 0 || q.station >= COUNT)) return null;
    return { ...r, drive: ['easy', 'real', 'auto'].includes(r.drive) ? r.drive : 'easy', weather: ['clear', 'cloudy', 'rain', 'fog'].includes(r.weather) ? r.weather : 'clear' };
  } catch { return null; }
}
export function loadRun(): SavedRun | null { try { return parseRun(localStorage.getItem(KEY)); } catch { return null; } }
export function saveRun(r: SavedRun): void { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* privát mód vagy betelt tár: a játék mentés nélkül is megy */ } }
export function clearRun(): void { try { localStorage.removeItem(KEY); } catch { /* nincs tár */ } }
