import { it } from 'vitest';
import { checkAuto } from './lib/sim.ts';
it('automata kifelé: 46–50 perc, minden megálló, korlát', () => checkAuto('out'), 120_000);
