# Folytató prompt: H8 HÉV szimulátor

Te veszed át a H8 HÉV szimulátor koordinálását ebben a mappában: `/Users/mac/Desktop/hev`. A felhasználóval magyarul, tegezve, tömören beszélj.

A teljes feladat és az elfogadási lista a `PROMPT.md`-ben van, az továbbra is érvényes. Ez a fájl azt mondja meg, hol tart a munka, és mi a következő lépés. Az előző Grok-kör 2026-12-26 21:40-kor átadta a projektet; a vonal játszható, de nincs kész.

## Olvasd el ebben a sorrendben

1. `PROMPT.md`: feladat, prioritások, mérföldkövek, „Kész, ha” lista
2. `reference/ADATLAP.md`: a vonal és a jármű adatai
3. `docs/ARCHITEKTURA.md`: koordináták, modulok, szabályok, eszközök
4. `docs/MUNKAREND.md`: a subagentek szabályai (minden megbízásban erre hivatkozz)
5. `docs/ATADAS_GROK.md`: a 2026-12-26 esti Grok-kör koordinátori átadása (ez az érvényes állapot)
6. `docs/atadas/*.md`: a munkások saját átadási jegyzetei
7. `docs/ANYAGOK.md`: a közös anyag- és textúrasegédek

Az átadási jegyzetek a munkások saját állításai. Ellenőrizd őket teszttel és képpel, mielőtt építesz rájuk.

## Hol tart

<!-- ALLAPOT -->
Átadva 2026-12-26 21:40-kor. A részletes koordinátori és munkásnapló: `docs/ATADAS_GROK.md`. Semmi nincs commitolva. A helyi Vite nem fut. A Vercel (`https://hev-h8.vercel.app`) a 21:10-es állapot. Az `out/.pause-gpu` fent van: shot/bench/compare `exit 2`.

A vonal játszható. Szimuláció kész (fizika, Knorr, automata, forgalom, sorompó). Mind a 20 megállónak saját modellje van. Utas és autó be van kötve. A 1:1 kész állapot, a 4K, a 01–19 compare és a 60 FPS cél nincs meg. `README.md` nincs. Hangbekötés nincs.

A 19:30-as állapottábla elavult. Aktuális bontás: `docs/ATADAS_GROK.md`.

| Terület | Állapot 21:40 |
|---|---|
| Szimuláció | Kész első változat: fizika, vezetés, automata, forgalom, sorompó. Jegyzet: `docs/atadas/sim.md` |
| Megállók | Mind a 20 saját modell. Kit: `src/stations/kit/`. Override: `src/stations/overrides.ts` |
| Pálya | Átjáró klaszter, Cinkota horgony, Rákos-patak mellvéd, gödöllői faalj. Tesztek 27/27. K-kör kép nincs |
| Terep | Palotakert ablak, lapos tető, átjáró GAP, busz/reklám első változat |
| Megjelenítés | Nappali lámpaciklus kihagyva. p95 még 16,7 ms fölött |
| Élet | Utas + autó bekötve a `library.ts`-ben. Beszállás nincs |
| Fülke / MXA | Korábbi kör javításai megvannak; fotós 1:1 nincs lezárva |

### Legfontosabb javítanivalók

1. Képes ellenőrzés a GPU-szünet után: átjárók, Mogyoród, Örs névtábla, utasok, dupla ház.
2. Teljesítmény: p95 ≤ 16,7 ms, teljes vonalas bench tiszta gépen.
3. 4K és 01–19 compare: specek készen, futás nem volt.
4. Hang, README, Szabadság tér peronfotó.
5. Sok megállóméret C-szintű; 1:1-nek ne nevezd.

### Döntések, eltérések

- A `PROMPT.md` hídlistája több helyen téves volt. Az OSM szerint a MÁV-vonal az 1,48 km-nél megy a HÉV fölött, az M0 9,0-nál, az M31 20,49-nél van; a teljes lista a `docs/atadas/palya.md`-ben.
- Az MXA utastere barna mintás huzattal és barna kapaszkodókkal készült, mert a H8/H9-es fotókon ez látszik. A kék huzat és sárga kapaszkodó a H5-ös kocsiké.
- Ütközőbakot az Örs-munkás ne építsen, a pályarétegben kész.
- A munkavezeték magassága a `net.contactHeight(km)`; az áramszedő ezt követi, ne vedd ki.
- Az F3-panel és a fényszóró be van kötve és képen ellenőrizve (`out/fin/`).
- Az alapértelmezett dátum 2026-05-20, mert a legtöbb fotó lombos évszakban készült.
<!-- /ALLAPOT -->

## Következő lépések

1. **Felmérés.** `git status`, `npx tsc --noEmit`, `npx vitest run`. A 19:30-as „szimuláció nincs elkezdve / megállók nincsenek” állapot már nem igaz.
2. Olvasd a `docs/ATADAS_GROK.md`-t: override-lista, mi maradt OSM-tömeg, mi nincs képen ellenőrizve.
3. GPU-s shot / compare / 4K / bench csak a felhasználó engedélyével. Előtte az `out/.pause-gpu` legyen eltávolítva.
4. Képes ellenőrzés: átjáró klaszter, Cinkota horgony, Mogyoród peron, Örs névtábla, utasok, nincs dupla ház.
5. Teljesítmény: `docs/TELJESITMENY.md`. A 60 FPS cél nem teljesül; teljes vonalas bench nem futott tiszta gépen.
6. Utána: hang, README, Szabadság tér fotó, 5. mérföldkő maradékai a `PROMPT.md` szerint.

## Szimuláció

A 19:30-as „még nem indult el” megbízás teljesítve. Állapot: `docs/atadas/sim.md`. A `createSimulation(world, options)` aláírása változatlan.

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
- Commit csak ha a felhasználó kéri. Vercelre a felhasználó 21:10-kor kért deployt: `https://hev-h8.vercel.app`. Új deploy csak kérésre.
- Becslést ne tüntess fel tényként, a nem teljesített pontot nevezd meg.
