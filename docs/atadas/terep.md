# Átadás: terep-munkás

## Kész, fut (képen megnézve)
- `src/world/ground.ts`: talajszint (nyitás ±50 m + simítás), igazítás a pályához, sík alépítmény + 1:1,5 rézsű, híd alatti mélyedés, 1 m-es rács 64 m-es csempékben.
- `src/world/layers/env/`: `tex.ts`, `geo.ts`, `tb.ts`, `quad.ts`, `env.ts`, `ground.ts`.
- Utak: `env/roadnet.ts`, `env/roads.ts`. Átjáróban a burkolat a fővágány tengelyétől `GAP = 2,7` m-en belül kimarad; a szegély/járda `dTrack > 3,4` és a külső él `> 2,85` m. Képen: `out/terep/r7_atjaro_1170.png`, `r7_atjaro_2710.png`, `r7_atjaro_13310.png` — a sín látszik, a járda nem lóg a sínek fölé.
- Anyagok: `src/render/mat/envArray.ts`, `mat/terrain.ts`, `mat/buildings.ts`. Textúrák: `tools/tex/env_*.ts` → `public/tex/buildings/env_*.webp`, `public/tex/terrain/*.webp`.
- Növényzet: `src/render/mdl/envTrees.ts`, `env/trees.ts`. Buszmegálló 3,6 m-es körzetében nincs bokor/fa.
- Épületek: `env/buildings.ts`. Palotakert: a 13 m-nél rövidebb panelfal is kap ablakot (`panelWin` / `panelSmall`); vak csak az 1,85 m alatti kiugró, a `bay` 1,15 m-ig megy. 4 szint fölött és `roof:shape=flat` esetén lapos tető + attika. `shop=garden_centre` (és doityourself/trade/agrarian/car) nem kap üzletportált. Képek: `out/terep/r7_palota_23600a.png`, `r7_palota_23600b.png`, `r7_palota_veg.png`; tető: `r7_iroda.png`, `r7_iroda_kozeli.png`; csarnok: `r7_csarnok.png`. Fotó: `reference/photos/18_palotakert/2023-09-29_Gödöllő_Palotakert_H8_HÉV_11.jpg` és `_12.jpg` (panel, ablak a látható vég-/oldalfalon is).
- Berendezés: `env/props.ts`, `src/render/mdl/envProps.ts`. Buszmegálló (`highway=bus_stop`), váró (`shelter=yes`), reklám (`advertising=*`). A Palotakert 009020 OSM-pont a parkban, járda nélküli oldalon van (7,8 m a tengelytől); a váró a járdás oldalra kerül (mért snap: 16441,65 / 10607,21). Méret és tájolás C. A r7 busz/reklám képek egy része elkészült (`r7_busz_1700.png`, `r7_busz_1700_vagany.png`); a Palotakerti r7 buszképek az `out/.pause-gpu` miatt nem futottak le. Korábbi kör: `r6_busz_*.png`, `r6_reklam_*.png`.
- `tests/terrain.test.ts`: NaN, darabhatár, fa a vágányon/úton/épületben, épület a vágányon. `npx tsc --noEmit` és `npx vitest run tests/terrain.test.ts` zöld (3/3).
- Távoli erdő: `env/far.ts`. 12 helyszín korábbi kör: `out/terep/hely12.jpg`.

## Félbehagyva
- Növényzet faj/sűrűség fotó szerinti hangolása.
- Épület szín/magasság, üzletnevek, panel-loggia mélység. Palotakert színe a fotón bézs/barna, a játékban szürkébb (C).
- Buszmegálló/reklám első változat: felirat, menetrend, valódi várótípus nincs. Kerepesi úton nincs OSM-járda, a váró a padkán áll.
- Állóvizek, patakmeder mélyítése, kerti kerítések, mozgó forgalom.
- Körvasút (km 1480) acél rácsos hídja: egyeztetni a pálya-munkással.
- Palotakert r7 buszképek: `out/terep/spec7b.json` újrafuttatása, ha a GPU-szünet feloldódik.

## Ismert hibák, kockázatok
- A csúcsszín 0..1 között maradjon.
- Átjárók a mellékvágányokra nem vágnak GAP-et.
- Mogyoród betonlap: a koordinátor javította (`stations/layer.ts`), nem nyúltam hozzá.
- Örs (km 0,3): a nagy épületek egyszerűek. Graffiti réteg csúnya. Zebra/felállási vonal közelről gyenge.
- HUD a shotokon Rákosfalva / km 1,1 marad Palotakerten is (`src/app/game.ts`, nem az enyém).
- Teljesítmény a r7 shot `stats()` szerint: 0,08–0,47 M háromszög, 42–105 hívás nézetenként. `npm run bench` nem futott.

## Következő lépések
1. Palotakert buszképek (`spec7b.json`), ha a GPU szabad. 2. Panel szín fotó alapján. 3. Busz/reklám részletek. 4. Tavak, patakmeder, kerti kerítés. 5. Körvasút-híd egyeztetése.

## Tanulságok
- Az `env_*` UV egész része a réteg; egy quad nem léphet ki a 256-os tartományból.
- Palotakert OSM-alaprajza sok 2–4 m-es falszakasz; a 13 m-es vakküszöb ezeket ablaktanalanná tette.
- Buszmegálló OSM-pontja gyakran a parkban vagy az úttesten van; járda nélküli oldalon a másik, járdás oldalra kell tenni.
- A képkészítés várhat a böngészőzárra és az `out/.pause-gpu`-ra.

## PONTOSSAG
| elem | szint | forrás |
|---|---|---|
| Utak nyomvonala, szélesség `width`/`lanes` címkével | A | OSM |
| Útszélesség címke nélkül, padka, lekerekítési sugár | C | típusfüggő becslés |
| Burkolati jelek kiosztása; zebrák helye | C; A | becslés; OSM |
| Átjáró GAP 2,7 m, szegélyvágás | C | képi ellenőrzés, nem mm-es felmérés |
| Talajszint | C | Copernicus GLO-30 felszínmodellből becsülve, a pályához igazítva |
| Híd alatti mélység, felüljárók űrszelvénye (6,9 m) | C | hídhosszból, becslés |
| Épületalaprajz; magasság/szintszám címkével | A | OSM |
| Magasság, homlokzat, szín, tetőforma címke nélkül | C | típus- és területfüggő becslés |
| Palotakert rövid panelfal ablakai | B | `H8_HÉV_11.jpg`, `_12.jpg`; a kiosztás C |
| 4 szint fölötti lapos tető; km 1,7 iroda 10 szint | A | OSM `building:levels=10`; attika mérete C |
| Muskátli Garden Virágcenter homlokzat | A | OSM `shop=garden_centre`, Vasút utca 23.; ipari burkolat C |
| Fák helye: `natural=tree`, `tree_row`; erdőfoltok határa | A | OSM |
| Egyéb növényzet helye, fajok, méretek | C | becslés, a megállófotók jellege alapján |
| Kerítések, falak, távvezetékek, parkolók nyomvonala | A | OSM |
| Kerítés fajtája címke nélkül, közvilágítás helye, autók | C | becslés |
| Buszmegálló helye | A | OSM `highway=bus_stop` |
| Buszmegálló járdára húzása, váró mérete, tájolás | C | OSM-pont gyakran a parkban/úttesten; méret nincs |
| Reklámtábla helye; irány, ha van `direction` | A | OSM |
| Reklámtábla mérete, felirat | C | nincs adat |
| Távoli földhasználat a 300 m-es sávon túl | C | nincs adat |

## Parancsok
`node out/terep/tm.ts terrain,roads,trees,buildings [darab-id,...]` · `npm run -s shot -- out/terep/spec7.json out/terep` · `npx tsc --noEmit` · `npx vitest run tests/terrain.test.ts` · `node tools/tex/env_{array,ground,leaves}.ts`
