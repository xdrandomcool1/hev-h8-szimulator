# Átadás: terep-munkás

## Kész, fut (képen megnézve mind a 12 helyszínen: `out/terep/hely12.jpg`, egyenként `out/terep/hely12/`; fotóval egyenként MÉG NINCS összevetve)
- `src/world/ground.ts`: talajszint (nyitás ±50 m + simítás), igazítás a pályához, sík alépítmény + 1:1,5 rézsű, híd alatti mélyedés, 1 m-es rács 64 m-es csempékben. A `track.test.ts` „a terep a vágányok alatt” pontja zöld volt.
- `src/world/layers/env/`: `tex.ts` (textúratömb rétegnevei), `geo.ts` (sík geometria, `Grid`, `obb`, `clipRect`), `tb.ts` (`tq`, `tqm`, `tbox`, `tcyl`: quad/doboz/cső réteggel), `quad.ts` (repedésmentes négyfa-háló), `env.ts` (`env(world)`: `surf`, `dTrack`, `dBuilding`, `dPlatform`, `poly`, `density`, `weights`), `ground.ts` (közeli, távoli, globális terep).
- Utak: `env/roadnet.ts` (szélesség, rámpák az úthálózaton, `base`, `conform`, `edge`, `cross`), `env/roads.ts` (burkolat, lekerekítés, szegély, járda, jelek, zebra, hidak, aluljárókapu, parkoló- és pályafelületek).
- Anyagok: `src/render/mat/envArray.ts`, `mat/terrain.ts` (env_ground, env_road, env_paint, env_leaf, env_leaf_static, env_water), `mat/buildings.ts` (env).
- Textúrák: `tools/tex/env_lib.ts`, `env_array.ts`, `env_ground.ts`, `env_leaves.ts` → `public/tex/buildings/env_*.webp`, `public/tex/terrain/*.webp`. Mind kódból rajzolt, fotó nincs bennük.

## Félbehagyva
- **Növényzet**: KÉSZ első változat: `src/render/mdl/envTrees.ts` (7 faj/bokor, 2 LOD + közös `env_canopy` gomoly), `env/trees.ts` (elhelyezés, fű). Hátravan: fajok és sűrűség fotó szerinti hangolása.
- **Épületek**: KÉSZ első változat: `env/buildings.ts` (`style` = típus szerinti szabályok, `bay` = mélyített nyílás 72 m-ig, `split` = L/T alaprajz téglalapokra, `roof`, templomtorony, kémény). Hátravan: fotó szerinti szín/magasság-hangolás, üzletnevek (`signs`), panel-loggia mélysége. `SKIP_BUILDINGS` (layers/buildings.ts) és `src/stations/overrides.ts` megvan; a vágánytengelyhez 3 m-nél közelebb nyúló épületet a réteg kihagyja (658672141, 849300780, 1073411798, 1240693355, 1258945340, 458862458): ezek a megállókéi.
- **Berendezés**: első változat: `env/props.ts` (kerítés, fal, sövény, lámpa, villanyoszlop + vezeték, távvezeték, parkoló autó, patak) és `src/render/mdl/envProps.ts` (env_lamp, env_pole, env_tower, env_car, env_van); réteg neve `props` (vegetation.ts). Hiányzik: buszmegálló, reklámtábla, állóvizek, a patakmeder mélyítése, mozgó forgalom nincs.
- `tests/terrain.test.ts` megvan (NaN, darabhatár, fa a vágányon/úton/épületben, épület a vágányon). Távoli erdőfalak és házcsoportok: `env/far.ts` (réteg: `fartrees`, global), első változat (képen megnézve: `out/terep/s5.jpg`).
- A Körvasút (km 1480) acél rácsos hídja a HÉV felett nincs; egyeztetni kell a pálya-munkással.

## Ismert hibák, kockázatok
- A csúcsszín 0..1 között maradjon (`b.color(>1)` uint8-ban átfordul, fekete lesz).
- Átjárók: az útburkolat a fővágány tengelyétől 2,7 m-en belül már kimarad (`GAP`, `cutTrack` a roads.ts-ben), a teszt zöld, de képen NINCS ellenőrizve. A mellékvágányokra nem vonatkozik.
- Km 17,0 (Mogyoród): nagy betonlap fekszik a vágányokon. Valószínűleg a `src/stations/layer.ts` tartalék peronja, nem ellenőriztem.
- Palotakert (km 23,6): a tagolt alaprajzú panelházak nagy része ablaktalan, mert a 13 m-nél rövidebb fal `panelBlank` (`style` a buildings.ts-ben). Örs (km 0,3): a nagy épületek túl egyszerűek.
- 11,5 km: egy hosszú csarnok a pálya mellett üzletportált kapott, fotóval ellenőrizendő. 1,7 km: 10 szintes ház nyeregtetővel (magas háznál lapos kell).
- A graffiti réteg csúnya. A zebra/felállási vonal képen nincs ellenőrizve.
- Mérés Node-ban, terheletlenül nem ismételve: legrosszabb darab a11_3 431 ms (minden saját réteg). A 12 helyen 0,16–0,52 M háromszög, 56–89 hívás (a teljes jelenet a `stats()` szerint). Textúra-GPU nincs megmérve, `npm run bench` nem futott.

## Következő lépések
1. Átjárók képe (pl. km 1,17; 2,71; 13,3), Mogyoród betonlap, Palotakert ablakai, magas házak lapos teteje. 2. A 12 kép összevetése a megállófotókkal, legalább két javítókör. 3. Buszmegálló, reklámtábla, tavak, patakmeder, kerti kerítések. 4. Körvasút-híd (1480) egyeztetése. 5. Textúra-GPU és mérés (`npm run bench`, csak engedéllyel).

## Tanulságok
- Az `env_*` UV egész része a réteg: `u = (id % 8)·256 + 1 + csempe`; egy quad nem léphet ki a 256-os tartományból, ezért quadonként külön csúcs és `planar()` eltolás kell.
- Sokvágányú udvarnál `dTrack` rács nélkül lassú volt (1178 ms); a közeli/távoli kettős rács oldotta meg.
- A hidak szükséges magasságát csak a lefelé menő rámpák UTÁN szabad számolni (M0, Széchenyi utca), különben kétszer emel.
- A `src/world/layers.ts`-t más munkása átmenetileg eltörheti; a `out/terep/bc.ts` csak a saját rétegeket építi.
- A képkészítés várhat a böngészőzárra (`out/.lock-*`): háttérben indítsd.

## PONTOSSAG
| elem | szint | forrás |
|---|---|---|
| Utak nyomvonala, szélesség `width`/`lanes` címkével | A | OSM |
| Útszélesség címke nélkül, padka, lekerekítési sugár | C | típusfüggő becslés |
| Burkolati jelek kiosztása; zebrák helye | C; A | becslés; OSM |
| Talajszint | C | Copernicus GLO-30 felszínmodellből becsülve, a pályához igazítva |
| Híd alatti mélység, felüljárók űrszelvénye (6,9 m) | C | hídhosszból, becslés |
| Épületalaprajz; magasság/szintszám címkével | A | OSM |
| Magasság, homlokzat, szín, tetőforma címke nélkül | C | típus- és területfüggő becslés |
| Fák helye: `natural=tree`, `tree_row`; erdőfoltok határa | A | OSM |
| Egyéb növényzet helye, fajok, méretek | C | becslés, a megállófotók jellege alapján |
| Kerítések, falak, távvezetékek, parkolók nyomvonala | A | OSM |
| Kerítés fajtája címke nélkül, közvilágítás helye, autók | C | becslés |
| Távoli földhasználat a 300 m-es sávon túl | C | nincs adat |

## Parancsok
`node out/terep/tm.ts terrain,roads,trees,buildings [darab-id,...]` (idő, háromszög; réteg még: props, far, fartrees) · `node out/terep/src.ts` (rámpák listája) · `npm run -s shot -- out/terep/s1.json out/terep/s1 --q "layers=terrain,far,roads,track"` · `node tools/tex/env_{array,ground,leaves}.ts` · `npx vitest run`
