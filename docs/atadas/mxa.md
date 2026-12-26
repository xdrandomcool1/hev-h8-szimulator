# Átadás: MXA jármű (mxa)

## Kész, futtatható
- `tools/blender/mxa_geo.py` geometriaépítő, AO (BVH), GLB-író · `tools/blender/mxa.py` külső, tető, alváz, forgóváz, árnyékvető, összeállítás · `tools/blender/mxa_saloon.py` utastér + kívülről látszó fülkebelső
- `public/models/mxa.glb` (5,9 MB): `M0 P0` közeli, `M1 P1` közepes, `M2 P2` távoli, `Ms Ps` árnyékvető
- `src/vehicle/`: `model.ts` (GLB-olvasó, kisegységgé összevonás), `materials.ts`, `textures.ts` (huzat, padló), `decals.ts` + `decals.json` (feliratatlasz, a Blenderrel közös), `train.ts` (**be van kötve**: TrainView, LOD, csontok, ajtók, kerekek, áramszedő, lámpák, setCabView)
- `src/vehicle/dims.ts`: új `FRONT.rake = 0.089`, `rakeY0 = 1.6` (homlok hátradőlése); más érték nem változott
- `tools/vehicle/viewer.html|ts`, `shots.ts`: önálló nézegető képekhez · `tests/vehicle.test.ts`: méretek ± 1 cm, illesztés a pályára, háromszögkeret

## Működési elv
Kisegységenként egy `LOD`, benne anyagonként egy `SkinnedMesh` (solid, fabric, floor, decal, lamp, glass + árnyékvető). 17 merev csont/kocsi (`BONE`), a mátrixokat a `carBones` írja a P kocsihoz képest. Csúcsonként: szín négyzetgyökösen kódolva (benne az AO), alfa 0 = festés zöldje, `aSurf` = érdesség, fémesség, belső tér, lámpaazonosító. A `cab` csont fülkenézetben nulla méretű: a fülkebelső-makett, a szélvédő és a fülke oldalüvege tűnik el.

## Parancsok (Mac terminál, projektgyökér)
- `/opt/homebrew/bin/blender -b -P tools/blender/mxa.py` (kb. 20 s)
- `node tools/vehicle/shots.ts out/mxa/s2.json out/mxa` (kamera a kocsi keretében)
- `/opt/homebrew/bin/blender -b -P out/mxa/prof.py | grep bogie` (háromszögek részegységenként)

## Állapot: a megbízás szerinti modell kész, a játékban ellenőrizve
Képek: `out/mxa/cmp_962.jpg`, `cmp_911.jpg`, `cmp_int.jpg` (fotó felül, modell alul; a 911 és az utastér nézőpontja csak közelítő), `d_side.jpg`, `e_back.jpg` (dir −1, zárófény), `c_curve.jpg` (R = 100 m, nagyegység, bal ajtók), játékban `g_saloon.png`, `h_cab.png`, `h_near.png`.

## Finomítási lehetőségek
1. Az áramszedő a `net.contactHeight(km)` magasságát követi (a pálya-munkás C-becslése); a `PANTO_WORK_Y = 5.5` csak tartalék.
2. A ponyva a kapcsolón kissé gömbölyű; a tetőgerinc szemből ívesebb a fotónál; a külső dobozok, tömlők becslések.
3. Koordinátor/render: a fényszóró kúpja a `src/render/lights.ts` `headlightFrom`-jával köthető be; a jármű csak a lámpabúrákat világítja.
4. GPU-időt nem mértem (`npm run bench` nem volt a megbízásban).

## Mért állapot
`npx vitest run tests/vehicle.test.ts`: 11 teszt zöld. Kisegység: közeli 149,7 e, közepes 21,4 e, távoli 1,2 e háromszög; 6 anyag + árnyékvető = 7 hívás közelről, 2 távolról (árnyékmenet nélkül).

## Tanulságok
- `lathe`/`facet`: a profilt a tengely mentén **növekvő t** szerint kell megadni, különben a lap befelé néz. `ring`: a profil belülről kifelé (növekvő o) haladjon.
- A GLB-hez nem kell GLTFLoader. A nézegető PMREM-je `far = 3000` nélkül fekete környezetet adott.
- Eltérés a megbízástól: a H8/H9 utastérfotókon (2023-09) **barna mintás huzat és barna kapaszkodó** van, kék válaszfallal. A kék huzat, sárga kapaszkodó a H5-ös fotón látszik, ezért a H8-as változat készült.
- A fotón a vonat homloklemeze valószínűleg ~0,25 m-rel a kapcsolósík mögött van; a `CAB.frontZ` miatt a homlok −8,905-ön maradt, a kapcsoló túlnyúlik rajta.

## PONTOSSAG
| elem | szint | forrás |
|---|---|---|
| kocsihossz, forgócsap- és tengelytáv, kerék, szélesség, padló, ülésosztás | B | ADATLAP 3. (hu.wikipedia) |
| ajtók, ablakok helye és mérete, homlok dőlése, tetőprofil | B | 2009-09-16 (962) kamera-visszafejtés, 2023-10-04 M0 _12, 2023-10-02 Sashalom_12 (910) |
| kocsihézag 0,76 m | B | ugyanott, mérések: 0,79 és 0,90 m |
| ülések (M 9+48, P 18+48), válaszfalak, színek, táblák | B | 2023-09-29 H8 utastér, 2023-09-27 Csömöri HÉV 1–8 |
| áramszedők helye és karhossza, munkamagasság a `contactHeight` szerint | C | fotóarány |
| forgóváz-rugózás, alvázládák, légtartályok, kocsivégi tömlők | C | becslés |
| belső magasságok, ülés- és kapaszkodóméretek | C | fotóarány |
| P kocsi pályaszáma | nincs adat | üresen marad, ha a `numbers` nem ad hármat egységenként |
