// Közös megálló-kit méretei. A/B/C a docs/atadas/megallo_kit.md táblájában.
/** Peron teteje a sínkorona felett (m). C: ADATLAP szerint nincs mért adat; a tartalék 0,30 m-t használ, a fotókon alacsony peron. */
export const PLATFORM_H = 0.30;
/** Peronél a vágánytengelytől legalább ennyi (m). C: űrszelvény + biztonság, a tartalékkal egyezik. */
export const EDGE_CLEAR = 1.55;
/** Alap peronszélesség, ha nincs OSM-mélység (m). C */
export const PLATFORM_W = 3.0;
/** Fehér peronszegély-csík szélessége (m). B: Rákosfalva, Sashalom, Cinkota, Szilasliget fotók. */
export const WHITE_W = 0.12;
/** Sárga biztonsági vonal szélessége (m). B: Rákosfalva, Sashalom, Nagyicce, Szilasliget. */
export const YELLOW_W = 0.10;
/** Sárga vonal a fehér szegély belső szélétől (m). C: fotóarány. */
export const YELLOW_INSET = 0.38;
/** Taktilis sáv szélessége (m). C: Gödöllőn látszik; a legtöbb köztes megállón az OSM tactile_paving=no. */
export const TACTILE_W = 0.40;
/** Kék HÉV névtábla. C: Nagyicce és Örs fotóarány. */
export const SIGN_W = 2.45, SIGN_H = 0.46, SIGN_POLE_H = 2.70;
/** Menetrendi vitrin. C: Szilasliget H-tábla alatti táblák, fotóarány. */
export const TT_W = 0.52, TT_H = 0.74, TT_POLE_H = 2.15;
/** Üveges esőbeálló (Rákosfalva). C: fotóarány. */
export const GLASS_W = 3.80, GLASS_D = 1.55, GLASS_H = 2.38;
/** Nyitott, féltetős váró. C: kisebb megállók; kevés közeli fotó. */
export const CANOPY_W = 4.00, CANOPY_D = 1.80, CANOPY_H = 2.45;
/** Pad. B: Rákosfalva zöld pad, Szilasliget sötét pad; méret C. */
export const BENCH_W = 1.70, BENCH_D = 0.52, BENCH_H = 0.82;
/** Kuka. B: Örs zöld henger, Szilasliget zöld tartály; méret C. */
export const BIN_R = 0.22, BIN_H = 0.88;
/** Zöld csőkorlát magassága (m). B: Örs; magasság C ~1,05. */
export const RAIL_H = 1.05;
/** Peronlámpa. C: Sashalom peronlámpa fotóarány, alacsonyabb az utcai 9 m-es oszlopnál. */
export const LAMP_H = 6.20, LAMP_ARM = 1.15;
/** HÉV-kék, a tartalék névtáblával egyező. B: Nagyicce kék tábla. */
export const HEV_BLUE = '#1f5fae';
