import type { StationData } from '../core/types.ts';
import type { LayerInput } from '../world/context.ts';
export interface StationInput extends LayerInput { station: StationData; /** a megálló közepének km-e */ km: number }
/** Egy megálló egyedi modellje. A darab origójához képest épít; a pályához kötött keretet a world.track.out.frame(...) adja. */
export interface StationDef { index: number; build(i: StationInput): void }
