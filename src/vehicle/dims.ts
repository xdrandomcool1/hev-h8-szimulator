// Az MXA fő méretei (méter). Forrás: reference/ADATLAP.md 3. fejezet. Ezt a külső modell, a fülke és a fizika is használja.
// Kocsi helyi kerete: origó a kocsi közepén, a sínkorona szintjén; X jobbra, Y fel, -Z a kocsi ELEJE felé (M kocsinál a vezetőfülke felé).
export const MXA = {
  carLength: 17.81, trainLength: 53.43, width: 2.68, height: 3.3, floor: 0.825,
  bogieDistance: 9.8, bogieWheelbase: 2.0, wheelDiameter: 0.7, gauge: 1.435,
  massM: 33500, massP: 24000, powerPerM: 400e3, vmaxKmh: 70, accel: 0.62, brake: 1.3,
  doorLeaf: 0.6, seatPitch: 1.462,
} as const;
/** Fülke: a homlokfal külső síkja z = -carLength/2 = -8.905. */
export const CAB = { frontZ: -8.905, /** hátfal, C becslés */ rearZ: -7.35, /** vezető szemmagassága ülve, sínkorona felett, C */ eyeY: 2.1, eyeX: 0, eyeZ: -7.85 } as const;
/** A szerelvény kocsisorrendje elölről hátra; a hátsó M kocsi megfordítva áll. */
export const CONSIST: { type: 'M' | 'P'; reversed: boolean }[] = [{ type: 'M', reversed: false }, { type: 'P', reversed: false }, { type: 'M', reversed: true }];
/**
 * Homlok (m, sínkorona felett / a kocsi tengelyétől). B: a 911-es szemből készült képéről arányosítva (szélesség = 2,68 m → 242 px/m),
 * a teljes magasságra így 3,30 m jött ki a sínkoronától, vagyis az adatlap magassága a sínkoronától értendő.
 * A külső modell és a fülke UGYANEZEKET a nyílásokat használja.
 */
export const FRONT = {
  apronY: 0.43, bandY0: 1.02, bandY1: 1.6, screenY0: 1.71, screenY1: 2.63, roofEdgeY: 2.97, roofY: 3.3,
  /** háromrészes szélvédő: teljes félszélesség és a két osztó helye */
  screenHalf: 1.215, pillarX: 0.625, cornerR: 0.07,
  destY: 2.8, destW: 0.9, destH: 0.16, lampY: 1.32, lampX: [0.8, 1.05],
  /** B: a homlok a fehér sáv teteje (rakeY0) felett hátradől: z = CAB.frontZ + rake * (y - rakeY0). A 962-es fotó kamerájának visszafejtéséből (2009-09-16_Budapest_HEV_R01). */
  rake: 0.089, rakeY0: 1.6,
} as const;
