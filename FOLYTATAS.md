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
(A leálláskor kitöltve.)
<!-- /ALLAPOT -->

## Következő lépések

1. **Felmérés.** `git status`, `npx tsc --noEmit`, `npx vitest run`, majd képek a játékból (`npm run -s shot -- spec.json out/mappa`). Állapítsd meg, mi fut és mi törött.
2. **A 2. mérföldkő befejezése.** Folytasd az öt félbehagyott területet, és indítsd el a hatodikat, amely még nem kezdődött el:
   - pálya, felsővezeték, átjárók (`docs/atadas/palya.md`)
   - MXA külső és utastér (`docs/atadas/mxa.md`)
   - vezetőfülke (`docs/atadas/fulke.md`)
   - megjelenítés, darabkezelés, bench (`docs/atadas/render.md`)
   - terep, épületek, utak, növényzet (`docs/atadas/terep.md`)
   - **szimuláció: nincs elkezdve**, megbízása lent
3. **Összekötés a `src/app/game.ts`-ben** (a koordinátor fájlja): F3-panel (`onPerf`), hang (`onMute`, `listeners`), a fülke `click` / `drag` / `release` / `highlight` / `eye` metódusai (a `CabExtras` interfész már várja őket).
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

- **Mutasd meg neki a vezetőfülkét, ha kész:** a 2023-as gödöllői és a 2011-es csepeli fotó mellé tett játékképpel, plusz egy előrenéző képpel vezetés közben. Írd mellé, melyik kezelőszerv működik, melyik díszlet, és mi becslés.
- A 3. mérföldkőnél képernyőképeket vár az Örs–Rákosfalva szakaszról.

## Ne felejtsd

- A `tests/track.test.ts` határait nem szabad lazítani.
- A `src/core/types.ts`, `src/sim/contract.ts`, `src/world/context.ts`, `src/world/layers.ts` és `src/app/game.ts` a koordinátoré.
- Google Maps, Street View, 3D Tiles: tilos forrásnak is. Fizetős szolgáltatás csak kérdés után.
- Távoli tárolóba ne tölts fel semmit, csak helyi commit.
- Becslést ne tüntess fel tényként, a nem teljesített pontot nevezd meg.
