// Billentyűkiosztás: egyetlen forrás a kezeléshez, a súgóhoz és a README-hez.
import type { ControlId } from '../sim/contract.ts';
export type Action = 'cam1' | 'cam2' | 'cam3' | 'cam4' | 'camNext' | 'auto' | 'perf' | 'help' | 'menu' | 'mute' | 'hud' | 'emergency' | 'pause' | 'mirror';
export interface KeyDef { code: string; key: string; what: string; control?: { id: ControlId; step?: number; set?: number; /** nyomva tartás alatt ez, elengedéskor `up` */ hold?: number; up?: number }; action?: Action }
export const KEYS: KeyDef[] = [
  { code: 'KeyD', key: 'D', what: 'Villa előre (0 → X → tolató → soros → párhuzamos → sönt)', control: { id: 'villa', step: 1 } },
  { code: 'KeyA', key: 'A', what: 'Villa vissza (a 0 mögött: hátramenet)', control: { id: 'villa', step: -1 } },
  { code: 'KeyW', key: 'W', what: 'Menetgomb: nyomva tartva felléptet, elengedve tartja a fokozatot', control: { id: 'menetgomb', hold: 2, up: 1 } },
  { code: 'KeyS', key: 'S', what: 'Menetgomb elengedése (kikapcsol)', control: { id: 'menetgomb', set: 0 } },
  { code: 'KeyF', key: 'F', what: 'Villamos fék erősebb (LE, 1–4)', control: { id: 'villamosfek', step: 1 } },
  { code: 'KeyR', key: 'R', what: 'Villamos fék gyengébb', control: { id: 'villamosfek', step: -1 } },
  { code: 'KeyG', key: 'G', what: 'Knorr légfék erősebb', control: { id: 'knorr', step: 1 } },
  { code: 'KeyT', key: 'T', what: 'Knorr légfék oldás felé', control: { id: 'knorr', step: -1 } },
  { code: 'Backspace', key: '⌫', what: 'Gyorsfék', action: 'emergency' },
  { code: 'KeyP', key: 'P', what: 'Rögzítőfék be/ki', control: { id: 'rogzitofek' } },
  { code: 'KeyJ', key: 'J', what: 'Bal ajtók nyitása', control: { id: 'ajto_bal', hold: 1, up: 0 } },
  { code: 'KeyL', key: 'L', what: 'Jobb ajtók nyitása', control: { id: 'ajto_jobb', hold: 1, up: 0 } },
  { code: 'KeyK', key: 'K', what: 'Ajtók zárása', control: { id: 'ajto_zar', hold: 1, up: 0 } },
  { code: 'KeyI', key: 'I', what: 'Indulásjelző', control: { id: 'csengo', hold: 1, up: 0 } },
  { code: 'Space', key: 'Szóköz', what: 'Kürt', control: { id: 'kurt', hold: 1, up: 0 } },
  { code: 'KeyU', key: 'U', what: 'Utastájékoztató bemondás', control: { id: 'hangos', hold: 1, up: 0 } },
  { code: 'KeyB', key: 'B', what: 'Fényszóró', control: { id: 'fenyszoro' } },
  { code: 'KeyN', key: 'N', what: 'Fülkevilágítás', control: { id: 'fulkefeny' } },
  { code: 'KeyV', key: 'V', what: 'Ablaktörlő', control: { id: 'ablaktorlo' } },
  { code: 'KeyO', key: 'O', what: 'Napellenző roló', control: { id: 'rolo' } },
  { code: 'KeyX', key: 'X', what: 'Homokoló', control: { id: 'homokolo', hold: 1, up: 0 } },
  { code: 'Digit1', key: '1', what: 'Vezetőfülke', action: 'cam1' }, { code: 'Digit2', key: '2', what: 'Utastér', action: 'cam2' },
  { code: 'Digit3', key: '3', what: 'Külső kamera', action: 'cam3' }, { code: 'Digit4', key: '4', what: 'Szabad kamera (nyilak, PgUp/PgDn, Shift)', action: 'cam4' },
  { code: 'KeyC', key: 'C', what: 'Következő kamera', action: 'camNext' }, { code: 'KeyQ', key: 'Q', what: 'Automata vezető be/ki', action: 'auto' },
  { code: 'KeyM', key: 'M', what: 'Hang be/ki', action: 'mute' }, { code: 'KeyH', key: 'H', what: 'Súgó', action: 'help' }, { code: 'F2', key: 'F2', what: 'Vezetési adatok be/ki', action: 'hud' }, { code: 'F3', key: 'F3', what: 'Mérőpanel', action: 'perf' }, { code: 'Pause', key: 'Pause', what: 'Szünet', action: 'pause' }, { code: 'Escape', key: 'Esc', what: 'Menü', action: 'menu' },
];
