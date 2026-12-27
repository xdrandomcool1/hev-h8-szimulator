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

**2026-12-27 (1.3.0):**
- **Átjárók:** az út burkolatát az útréteg viszi át folytonosan a vágányon (`env/roads.ts`, `roadnet.ts` `base()`/`deck()`), a pályaréteg csak a nyomcsatornát és a labirintkorlátot adja. Útszélesség-váltásnál átmenet, felsővezeték-oszlop nem áll úttesten.
- **Járművek:** `src/render/mdl/cars.ts` (7 típus, két részletesség), forgalom: `dyn/cars.ts` (íves kanyar, elsőbbség, követés, valódi útmagasság).
- **Jelzőlámpák:** `dyn/lights.ts`. Csomópontonként egy `LightGroup`; gyalogoslámpa, konzolos lámpa, összehangolás a HÉV-sorompóval. Teszt: `tests/traffic.test.ts`.
- **Házak:** 70 egyenként azonosított ház a fülkevideóból (`env/houses.ts`), telekkerítések (`env/yards.ts`), ereszcsatorna. Összevetéshez: `tools/tour.js` `strips()`.
- **Játék:** mentés és folytatás (`app/progress.ts`), szünet, hibaképernyő, töltőképernyő, játékvezérlő (`app/pad.ts`).
- **Kocsimozgás:** `src/sim/ride.ts` (kocsinként bólintás, dőlés, rugózás, oldalkitérés), a szekrényre a `train.ts` `swayMatrix()` teszi rá; a forgóvázak a sínen maradnak. A fülke, az utasok, a fej és a kerékkopogás hangja ehhez igazodik. Kapcsoló: `prefs.motion`. A külső kamera a rugózás nélküli `leadRail` keretet követi.
- **Indulás:** a töltőképernyő megvárja az összes látható szakaszt és a képkockák kisimulását (`game.ts` `warmGpu()`); új menetnél a régi vonat anyagai csak 3 s múlva szabadulnak fel.
- **Éjszaka és eső:** a `hevLit` és a `hevWet` uniform tömb lett (`shared.ts`), mert számként a three lemásolta, és a fény, illetve a nedvesség a már lefordult anyagokon nem érvényesült.
- **Nyitott:** a házak többségének homlokzata becslés (C), a 13 C szintű fontos épülethez most sem volt fotó; teljes vonalas bench; Intel-változat kipróbálása.

**2026-12-27 (1.2.0):** a metrós játék utasai (`src/people/`: `motion.ts`, `crowd.ts`, `riders.ts`), újramodellezett utastér (`tools/blender/mxa_saloon.py`), kitöltött és részletezett váltók, vonal menti sáv a fülkevideó alapján (`src/world/layers/env/corridor.ts`), 31 homlokzat fotóról (`env/landmarks.ts`), alacsony meszelt peronok, tető alatti fények. Nézegető: `tools/tour.js` (`lm`, `along`). Nyitott: 13 C szintű homlokzat, Intel-változat kipróbálása.

<!-- ALLAPOT -->
2026-12-27 hajnali állapot (Claude). A repó publikus: https://github.com/xdrandomcool1/hev-h8-szimulator, a munkaág `kiadas` → `origin/main`. A helyi `main` az eredeti előzmény, nem publikált (benne van a privát e-mail-cím, **ne pushold**).

| Terület | Állapot |
|---|---|
| Vezetés | Egyszerű mód (`src/app/easy.ts`) és tanácsadó (`coach.ts`); teszt igazolja, hogy a tanácsot követve mindkét irány végigvihető. A valódi fülke az 5-ös gombbal |
| Kijelző | Vonalsáv, térkép, vonatlista, jelző, pontozás, menetlevél (`hud.ts`, `map.ts`, `service.ts`) |
| Élet | Peronon várakozó, fel- és leszálló utasok (`perons.json`), sávos forgalom 7 járműtípussal |
| Fény, idő | Derült, borult, eső, köd; éjszakai lámpák javítva; a fényforrások száma nem változhat futás közben |
| Vonal | Szakaszonkénti növényzet, 36 fontos épület saját homlokzattal (`env/landmarks.ts`) |
| Hang | `src/app/sound.ts`, magyar bemondás a rendszer hangjával |
| Mac-alkalmazás | `npm run app` → `release/*.dmg` (arm64, x64), ad-hoc aláírással. A `productName` csak ASCII lehet, ékezettel az Electron indításkor összeomlik |

Nyitott: a C szintű homlokzatokhoz fotó; 4K és 01–19 fotó-összevetés; teljes vonalas bench (az `out/.pause-gpu` továbbra is fent van); a Vercelen a 2026-12-26 21:10-es változat fut.

Bejáró eszköz: fejlesztői szerver mellett a böngészőkonzolban `tools/tour.js`. Új megállómodell vagy jelző után: `node tools/data/perons.ts`, `node tools/data/signals.ts`.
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
