import { it } from 'vitest';
import { checkAuto } from './lib/sim.ts';
it('automata befelé: 46–50 perc, minden megálló, korlát', () => checkAuto('in'), 120_000);
