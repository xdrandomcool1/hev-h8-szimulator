# Folytató prompt: H8 HÉV szimulátor

Te veszed át a H8 HÉV szimulátor koordinálását ebben a mappában: `/Users/mac/Desktop/hev`. A felhasználóval magyarul, tegezve, tömören beszélj.

A teljes feladat és az elfogadási lista a `PROMPT.md`-ben van, az továbbra is érvényes. Ez a fájl azt mondja meg, hol tart a munka, és mi a következő lépés. Az előző menet a használati keret miatt állt le, nem azért, mert kész lett.

## Olvasd el ebben a sorrendben

1. `PROMPT.md`: feladat, prioritások, mérföldkövek, „Kész, ha” lista
2. `reference/ADATLAP.md`: a vonal és a jármű adatai
3. `docs/ARCHITEKTURA.md`: koordináták, modulok, szabályok, eszközök
4. `docs/MUNKAREND.md`: a subagentek szabályai (minden megbízásban erre hivatkozz)
5. `docs/atadas/*.md`: a leállított munkások saját átadási jegyzetei
6. `docs/ANYAGOK.md`: a közös anyag- és textúrasegédek

Az átadási jegyzetek a munkások saját állításai. Ellenőrizd őket teszttel és képpel, mielőtt építesz rájuk.

## Hol tart

<!-- ALLAPOT -->
Leállítva 2026-12-26 19:29-kor, az 5 órás keret 95 %-ánál. Az utolsó állapot: 59/59 teszt zöld, a `tsc` és a `vite build` hibátlan, a játék konzolhiba nélkül indul.

Az 1. mérföldkő kész. **A 2. mérföldkő félkész**, a 3–5. el sem kezdődött. Ellenvonat, hang, valódi fizika, egyedi megálló, `README.md` nincs.

| Terület | Állapot | Koordinátori ellenőrzés |
|---|---|---|
| Pálya, felsővezeték, átjárók | Első változat kész, a munkása lezárta. | A `track` + `track_extra` 23 tesztje zöld, a határok változatlanok. Képen jó: sín, zúzottkő, oszlopok, MÁV-híd. Fotóval azonos nézőpontú képpár nincs. |
| MXA | Első változat kész, a munkása lezárta: külső, utastér, ajtók, forgóvázak, áramszedő, visszajelzők, LOD. | A `vehicle` 11 tesztje zöld (± 1 cm). A 962-es fotó mellett az arányok jók, a zöld kicsit élénk. A 911-es és az utastér-összevetés kamerája csak közelítő, az utastér világosabb és üresebb a fotónál. |
| Vezetőfülke | Első változat kész, a munkása lezárta. Mind a 25 kezelőszervnek mozgó csomópontja, mind a 12 lámpának saját fénye van. Leírás: `docs/FULKE.md`. | A `cab` 8 tesztje zöld. A játékbeli előrenézet jó (`out/fulke/jatek_elore.png`). A két fotó mellett az elrendezés egyezik, de az árnyékos rész túl sötét (Knorr-szelep, billenőkapcsolók, csövek), a szék és a taburett nem hasonlít eléggé. Hátranézve átlátszó rés van az ajtófülke két oldalán. |
| Megjelenítés | Első változat kész, a munkása lezárta: ég, felhők, pára, 3 fokozatú árnyék, darabkezelő, minőségszintek, F3-panel, bench. | A `render` 8 tesztje zöld. **A sebességcél nem teljesül:** munkaidő p95 20,5 ms (fülke) és 21,0 ms (külső) 500 m-en, terhelt gépen mérve; a határ 16,7 ms, és ekkor még csak 1,24 M háromszög volt a képen. A teljes vonalas bench egyszer sem futott. |
| Terep, utak, növényzet, épületek | Első változat kész: terep, utak, fák, épületek (panelház, kertváros, tető, ablak), kerítés, lámpa, villanyoszlop, autó, patak, távoli erdők. **Leállítva, zárójelentés nélkül**; a jegyzete naprakész. | A `terrain` tesztjei zöldek. A panelházak a játékban jól mutatnak. A 12 helyszín képét (`out/terep/hely12.jpg`) a koordinátor nem nézte át, fotóval egyik sincs összevetve. |
| Szimuláció | **Nincs elkezdve**, csak a próbaváltozat fut. | A műszerek egy része próbaértéket mutat, ellenvonat nincs, a sorompó mindig nyitva. |
| Megállók | **Nincs elkezdve**, mindenhol az egyszerű alapváltozat áll. | – |

### Legfontosabb javítanivalók

1. **A fülke megvilágítása:** az árnyékos részek legyenek a fotókhoz hasonló világosságúak.
2. **Teljesítmény:** a szűk hely a képpontshader (`dpr=0.75` mellett 40–50 %-kal rövidebb képkocka). Csökkentés után mérj terheletlen gépen, más munkások nélkül, a teljes vonalon is (`docs/atadas/render.md`).
3. **Épületek:** Palotakertnél sok panelfal ablaktalan, az 1,7 km-nél egy 10 szintes ház nyeregtetős, Örs nagy épületei túl egyszerűek (ezeket az Örs-munkás váltja le). Hiányzik a buszmegálló, a reklámtábla és az állóvíz.
4. **Mogyoród (17,0 km): nagy betonlap fekszik a vágányokon**, valószínűleg a `src/stations/layer.ts` ideiglenes peronja. Az átjáróknál az út már kimarad a sínek fölül, de ezt képen ellenőrizni kell.
5. **Fülke:** a hátsó rés javítása (újrasütés kell, `docs/atadas/fulke.md`), a szék, a Knorr-szelep.
6. **Egérkezelés:** a `src/app/game.ts` már hívja a fülke `pick`, `highlight`, `click`, `drag`, `release` függvényeit, de élőben még senki nem próbálta ki.

### Döntések, eltérések

- A `PROMPT.md` hídlistája több helyen téves volt. Az OSM szerint a MÁV-vonal az 1,48 km-nél megy a HÉV fölött, az M0 9,0-nál, az M31 20,49-nél van; a teljes lista a `docs/atadas/palya.md`-ben.
- Az MXA utastere barna mintás huzattal és barna kapaszkodókkal készült, mert a H8/H9-es fotókon ez látszik. A kék huzat és sárga kapaszkodó a H5-ös kocsiké.
- Ütközőbakot az Örs-munkás ne építsen, a pályarétegben kész.
- A munkavezeték magassága a `net.contactHeight(km)`; az áramszedő ezt követi, ne vedd ki.
- Az F3-panel és a fényszóró be van kötve és képen ellenőrizve (`out/fin/`).
- Az alapértelmezett dátum 2026-05-20, mert a legtöbb fotó lombos évszakban készült.
<!-- /ALLAPOT -->

## Következő lépések

1. **Felmérés.** `git status`, `npx tsc --noEmit`, `npx vitest run`, majd képek a játékból (`npm run -s shot -- spec.json out/mappa`). Állapítsd meg, mi fut és mi törött.
2. **A 2. mérföldkő befejezése.** **Először a szimulációt indítsd el**, mert az még hiányzik a végigvezethető vonalhoz. Utána jöhet az öt meglévő terület javítása a jegyzeteik alapján:
   - pálya, felsővezeték, átjárók: már csak finomítás és fotó-összevetés (`docs/atadas/palya.md`)
   - MXA külső és utastér: már csak finomítás (`docs/atadas/mxa.md`)
   - vezetőfülke (`docs/atadas/fulke.md`)
   - megjelenítés, darabkezelés, bench (`docs/atadas/render.md`)
   - terep, épületek, utak, növényzet (`docs/atadas/terep.md`)
   - **szimuláció: nincs elkezdve**, megbízása lent
3. **Összekötés a `src/app/game.ts`-ben** (a koordinátor fájlja): hang (`onMute`, `listeners`), betöltőképernyő (`view.ready(700)`), az egérkezelés kipróbálása.
4. **3. mérföldkő:** Örs vezér tere – Rákosfalva végleges minőségben. Egy megálló-munkás készítse el a közös megállókészletet (`src/stations/kit/`) és Örs, Rákosfalva, Nagyicce modelljét. Mutasd meg a felhasználónak képekkel.
5. **4. mérföldkő:** a többi 17 megálló három csoportban: Sashalom–Cinkota, Ilonatelep–Szilasliget, Mogyoród–Gödöllő.
6. **5. mérföldkő:** ellenvonatok, hangok, finomítás, független ellenőr, teljes bench, `README.md`, `docs/PONTOSSAG.md`, elfogadási lista.

## A szimuláció-munkás megbízása (még nem indult el)

- **Saját fájlok:** `src/sim/**` a `contract.ts` kivételével, `src/render/dyn/signals.ts`, `tests/sim.test.ts`.
- **Fizika** az ADATLAP értékeivel: M 33,5 t, P 24 t, motorkocsinként 4×100 kW, 0,62 m/s² gyorsulás 0–55 km/h között, 1,3 m/s² fékezés, emelkedő- és ívellenállás, tapadás.
- **Vezetési logika** az ADATLAP „Vezetés logikája” szerint: menetgomb, villa, 23 fokozat áramfüggő léptetéssel, LE és 1–4 villamos fék, Knorr D2 fővezetékkel és fékhengerrel, légsűrítő. Indulás csak zárt ajtóval és oldott fékkel; ajtónyitás csak álló helyzetben, a peron felőli oldalon (`stations.json` peronoldalai).
- **Automata vezető** a kezelőszerveken át: a sebességkorlátokat betartja, minden peronnál megáll, a teljes utat 46–50 perc alatt teszi meg mindkét irányban. Node-ban, megjelenítés nélkül is fusson teszthez.
- **Forgalom** a `public/data/timetable.json` valós H8/H9 menetrendjéből (`traffic: TrainPose[]`), a sorompók állapota (`crossing(node)`), bal oldali közlekedéssel.
- Az interfész a `src/sim/contract.ts` `Simulation` típusa; a `createSimulation(world, options)` aláírása marad.

## Subagentek

- Típus: `hev-worker` (Opus 5.6, `high`). Egyszerre legfeljebb 5, a felhasználó előírása szerint. A 16 GB memória már öttel is feszes.
- **Az öt párhuzamos munkás nagyon gyorsan fogyasztja az 5 órás keretet.** Indítás előtt nézd meg a keretet; ha a felhasználó másképp nem kéri, egyszerre 2–3 munkással haladj.
- A munkások nem commitolnak, azt a koordinátor teszi. Jelentésüket képpel és teszttel ellenőrizd.

## Eszközök

| Parancs (Mac terminál, projektgyökér) | Mire jó |
|---|---|
| `npm run dev` | a játék böngészőben |
| `npm run data` | `reference/data` → `public/data` |
| `npm test` | elfogadási és egységtesztek |
| `npm run -s shot -- spec.json out/mappa` | képernyőképek a játékból |
| `node tools/compare.ts spec.json` | fotó és játék egymás mellett (`docs/osszevetes/`) |
| `node tools/pose.ts pontok.json` | fotó kamerájának visszaszámolása ismert pontokból |
| `npm run bench` | teljesítménymérés (állapota: `docs/atadas/render.md`) |

## Amit a felhasználó külön kért

- **Vezetőfülke:** az első változat három képét (előrenézet, 2023-as és 2011-es fotó mellett) már megkapta. A javított változatot is mutasd meg neki.
- A 3. mérföldkőnél képernyőképeket vár az Örs–Rákosfalva szakaszról.

## Ne felejtsd

- A `tests/track.test.ts` határait nem szabad lazítani.
- A `src/core/types.ts`, `src/sim/contract.ts`, `src/world/context.ts`, `src/world/layers.ts` és `src/app/game.ts` a koordinátoré.
- Google Maps, Street View, 3D Tiles: tilos forrásnak is. Fizetős szolgáltatás csak kérdés után.
- Távoli tárolóba ne tölts fel semmit, csak helyi commit.
- Becslést ne tüntess fel tényként, a nem teljesített pontot nevezd meg.
