# Átadás: PÁLYA-munkás (`palya`)
Állapot: 2026-12-26, 21:20. Saját fájlok: tools/data/track.ts, src/core/track.ts, src/world/layers/track*.ts, src/render/{mat,mdl}/track.ts, src/render/dyn/crossings.ts, public/tex/track, tools/tex/track.ts, tests/track_extra.test.ts, docs/atadas/palya.md, out/palya/**.

## Kész (adat, tesztelve)
- `npx vitest run tests/track.test.ts tests/track_extra.test.ts`: **27/27 zöld**. A `tests/track.test.ts` határai érintetlenek. `track.json` nem változott, `npm run data` nem kellett.
- `src/core/track.ts`: `net.contactHeight(km)` változatlan; a munkavezeték ezt követi.
- Ütközőbak a pályarétegben marad (`track_signs.ts`).

## Ebben a körben javítva (kód kész, k-körös kép a GPU-szünet miatt NEM készült)
- **Átjáróburkolat:** az OSM vágányonként külön `level_crossing` csomópontot ad. Eddig minden csomópont külön aszfaltlapot és rámpát épített (Thököly, Ostoros, Rákosfalva ráképei: átfedő lapok, rés, kilátszó alj). `clusterCrossings` (`track_plan.ts`) egy telephelyre vonja össze őket; a burkolat `CROSS_REACH = 12` m-en belül minden keresztezett vágányt lefed. Sashalom 3,27 km két külön útja külön marad.
- Alj- és ágyazatkihagyás ugyanezzel a 12 m-es sugárral (`track.ts`), hogy a 8 m-en kívül eső szélső vágány (Ostoros) se kapjon aljat az aszfaltba.
- **Cinkota vakvágány 6,54 km:** a vezeték a fővonali keretállásra volt kötve, saját horgony nem épült. Most a vágány végén helyi batten-oszlop van (`anchorAt` csak a saját vonal oszlopát fogadja el horgonynak). A farokvezeték 0,9 m-től kirajzolódik (`track_cat.ts`). Magasság továbbra is `contactHeight`.
- **Rákos-patak híd:** a 2018-as fotó tömör beton mellvédjét magasabbra vettem (0,78 m + zöld korlát; magasság fotóarány, C).
- **Gödöllő végállomás alj:** a 2023-as fotó faaljat mutat, a `km > 24580` betonalj-szabályt kivettem.

## Látvány: j-kör (javítás ELŐTT) megnézve
`out/palya/j_*.png` (20:54–20:55): Örs, Rákosfalva, Thököly, MÁV-híd, Rákos-patak, Szilas 5,90, Cinkota. Az átjárórámpák töredezettek, több lapon átfedés. A k-kör (`out/palya/k.json`, 29 kamera: Örs, Rákosfalva, MÁV 1,48, Cinkota, Ostoros, M0, Szilas 12,15, 13,31, Mogyoród, M31, Gödöllő) **nem futott le**: `out/.pause-gpu` 20:55 óta fent van, a shot kilép 2-vel. A javításokról ezért nincs új képernyőkép; késznek nem nevezem a látványt.

## Ismert / megmaradt
- Koordinátori `out/survey/atjaro_*.png` (19:53) a burkolat előtti állapot; a j-körön a burkolat már megvan, de a rámpa hibás volt — a klaszterezés ezt célozza, képen még ellenőrizendő.
- Mogyoród peron betonlap: `stations/layer.ts`, nem nyúltam hozzá. A survey `mogyorod_peron.png` sínjei között már nincs betonlap.
- Útátjáróban a roads GAP 2,7 m; a pálya burkolata 3,25 m-ig ér. Ha a k-képen rés marad, a roads a terep-munkásé.
- MÁV 25 kV felsővezeték nincs. Képek sötétek: megjelenítés, nem pályaanyag.
- Sorompó állapotát a `sim.crossing` adja; a megjelenítés `src/render/dyn/crossings.ts`.

## Következő
1. Ha megszűnik `out/.pause-gpu`: `npm run -s shot -- out/palya/k.json out/palya`, képeket megnézni, szükség esetén 2. javítókör.
2. Ellenőrizni: Ostoros 4 vágány egy burkolaton; 13,31 két OSM-út egy telephely; Cinkota horgony; Rákos-patak mellvéd; Gödöllő faalj.

## Parancsok (Mac, projektgyökér)
`npx vitest run tests/track.test.ts tests/track_extra.test.ts` · `npm run -s shot -- out/palya/k.json out/palya`

## PONTOSSAG
| Elem | Szint | Forrás |
|---|---|---|
| Vágánytengely, hossz | A | OSM, track.test ±0,5 m |
| Átjáró helye, útszélesség | A | OSM node + highway |
| Átjáró burkolat félhossz, rámpa 5,4 m | C | roads GAP + fotóarány |
| Vágánykeresés 12 m az átjárónál | C | Cinkota négyvágányos telephely |
| Rákos-patak híd mellvéd, zöld korlát | B/C | 2018-as fotó; magasság arányból |
| Cinkota vakvágány horgonyoszlop | C | vezetékvég; hely a vágány mellett |
| Gödöllő végállomás faalj | B | 2023-as végállomási fotók |
| Munkavezeték magasság | C | `contactHeight`; átjárón 5,9, MÁV-híd alatt 5,2 |
| M0 híd | B | 2023 M0 felüljáró fotók |
