# Átadás: terep-munkás

## Kész, fut (képen is megnézve: `out/terep/s2.jpg`, 4 helyszín; még nincs fotóval összevetve)
- `src/world/ground.ts`: talajszint (nyitás ±50 m + simítás), igazítás a pályához, sík alépítmény + 1:1,5 rézsű, híd alatti mélyedés, 1 m-es rács 64 m-es csempékben. A `track.test.ts` „a terep a vágányok alatt” pontja zöld volt.
- `src/world/layers/env/`: `tex.ts` (textúratömb rétegnevei), `geo.ts` (sík geometria, `Grid`, `obb`, `clipRect`), `tb.ts` (`tq`, `tqm`, `tbox`, `tcyl`: quad/doboz/cső réteggel), `quad.ts` (repedésmentes négyfa-háló), `env.ts` (`env(world)`: `surf`, `dTrack`, `dBuilding`, `dPlatform`, `poly`, `density`, `weights`), `ground.ts` (közeli, távoli, globális terep).
- Utak: `env/roadnet.ts` (szélesség, rámpák az úthálózaton, `base`, `conform`, `edge`, `cross`), `env/roads.ts` (burkolat, lekerekítés, szegély, járda, jelek, zebra, hidak, aluljárókapu, parkoló- és pályafelületek).
- Anyagok: `src/render/mat/envArray.ts`, `mat/terrain.ts` (env_ground, env_road, env_paint, env_leaf, env_leaf_static, env_water), `mat/buildings.ts` (env).
- Textúrák: `tools/tex/env_lib.ts`, `env_array.ts`, `env_ground.ts`, `env_leaves.ts` → `public/tex/buildings/env_*.webp`, `public/tex/terrain/*.webp`. Mind kódból rajzolt, fotó nincs bennük.

## Félbehagyva
- **Növényzet**: KÉSZ első változat: `src/render/mdl/envTrees.ts` (7 faj/bokor, 2 LOD + közös `env_canopy` gomoly), `env/trees.ts` (elhelyezés, fű). Hátravan: fajok és sűrűség fotó szerinti hangolása, távoli erdő a 300 m-es sávon túl, a fűcsomók túl élénkek/ritkák.
- **Épületek**: KÉSZ első változat: `env/buildings.ts` (`style` = típus szerinti szabályok, `bay` = mélyített nyílás 72 m-ig, `split` = L/T alaprajz téglalapokra, `roof`, templomtorony, kémény). Hátravan: fotó szerinti szín/magasság-hangolás, üzletnevek (`signs`), panel-loggia mélysége. `SKIP_BUILDINGS` (layers/buildings.ts) és `src/stations/overrides.ts` megvan; a vágánytengelyhez 3 m-nél közelebb nyúló épületet a réteg kihagyja (658672141, 849300780, 1073411798, 1240693355, 1258945340, 458862458): ezek a megállókéi.
- **Berendezés**: első változat: `env/props.ts` (kerítés, fal, sövény, lámpa, villanyoszlop + vezeték, távvezeték, parkoló autó, patak) és `src/render/mdl/envProps.ts` (env_lamp, env_pole, env_tower, env_car, env_van); réteg neve `props` (vegetation.ts). Hiányzik: buszmegálló, reklámtábla, állóvizek, a patakmeder mélyítése, mozgó forgalom nincs.
- `tests/terrain.test.ts` megvan (NaN, darabhatár, fa a vágányon/úton/épületben, épület a vágányon). Távoli erdőfalak és házcsoportok: `env/far.ts` (réteg: `fartrees`, global), első változat, képen ellenőrizendő (`out/terep/s5.json`).
- A Körvasút (km 1480) acél rácsos hídja a HÉV felett nincs; egyeztetni kell a pálya-munkással.

## Ismert hibák, kockázatok
- A csúcsszín 0..1 között maradjon (`b.color(>1)` uint8-ban átfordul, fekete lesz).
- A graffiti réteg csúnya. A zebra/felállási vonal képen nincs ellenőrizve.
- Legrosszabb darab: a11_3 (Cinkota kocsiszín) terep 336 ms, utak a32_20: 45 ms; terep összesen 2,69 M háromszög a teljes vonalon.

## Következő lépések
1. A `props` réteg képi ellenőrzése (`out/terep/s4.json`). 2. Buszmegálló, reklámtábla, tavak. 3. Távoli táj hangolása. 4. A darabidő ellenőrzése 700 ms-re. 5. 12 helyszín (0,3; 1,7; 4,0; 5,7; 7,5; 9,0; 11,5; 15,0; 17,0; 18,9; 21,0; 23,6 km) vezetőszemből és 40 m-ről, összevetés fotóval, keretmérés.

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
`node out/terep/tm.ts terrain,roads,trees,buildings [darab-id,...]` (idő, háromszög) · `node out/terep/src.ts` (rámpák listája) · `npm run -s shot -- out/terep/s1.json out/terep/s1 --q "layers=terrain,far,roads,track"` · `node tools/tex/env_{array,ground,leaves}.ts` · `npx vitest run`
