# Átadás: Grok-koordinátor → következő fejlesztő

Dátum: 2026-12-26, kb. 21:40. Mappa: `/Users/mac/Desktop/hev`. Semmi nincs commitolva. A `FOLYTATAS.md` 19:30-as állapota **elavult** (ott a szimuláció és a megállók még „nincs elkezdve”).

A felhasználó kérése: írd le, mit csinált a koordinátor, és mit a subagentek. Claude veszi át a fejlesztést.

## Hol tart most

A vonal játszható. Mind a 20 megállónak saját `src/stations/sNN_*.ts` modellje van, a registry ezeket köti be. A 1:1 kész állapot, a 4K kör, a 01–19 fotó-összevetés és a 60 FPS cél **nincs** meg.

| Hol | Állapot 21:40-kor |
|---|---|
| Helyi Vite | **nem fut**. Korábban `npm run dev` → `http://localhost:5173/` |
| Vercel | `https://hev-h8.vercel.app` — 21:10-es production deploy. Az utas/autó bekötés és a későbbi `overrides.ts` sorok **nincsenek** fent |
| GPU | `out/.pause-gpu` fent van. A `tools/browser.ts` emiatt `exit 2`-vel kilép. Shot / bench / compare ne induljon, amíg a felhasználó nem kéri |
| Git | `main`, sok módosított és untracked fájl. Commit nem készült |
| `tsc` | a Vercel-build előtt zöld volt; utána override + library bekötés után is `npx tsc --noEmit` zöld |
| Pályateszt | `npx vitest run tests/track.test.ts tests/track_extra.test.ts` → 27/27 zöld (21:20) |

## Amit a koordinátor csinált

1. A `FOLYTATAS.md` alapján felmérte a 19:30-as állapotot, majd a felhasználó kérésére Grok `hev-worker` rajt indított (sim, fülke, terep, render, pálya, megállók, fotó, NPC/autó/sorompó).
2. Amikor a gép túlterhelődött (load 30–50, több headless Chrome), leállította a shot/bench/compare folyamatokat, létrehozta az `out/.pause-gpu` fájlt, és a `tools/browser.ts` `open()` elejére tette a szünetellenőrzést.
3. Elindította a helyi szervert, leírta a vezetést. A felhasználó kérte, hogy a játékot ne próbálja ki helyette.
4. A megálló-munkások által kért, **ténylegesen saját modellel kiváltott** OSM-épületeket felvette a `src/stations/overrides.ts`-be. Ahol a munkás csak feliratot/kerítést tett, és a tömeget az OSM-réteg adja, **nem** override-olt (különben eltűnne a ház).
5. Az élet-munkás kérésére bekötötte: `src/render/library.ts` → `import './dyn/people.ts'` és `import './dyn/cars.ts'`. A sorompó (`dyn/crossings.ts`) már a `mat/track.ts`-ből töltődött.
6. A felhasználó kérésére Vercelre tette a 21:10-es állapotot: projekt `hev-h8`, `vercel.json`, `.vercelignore` (reference/out/docs/tools/tests kimarad). A production URL-t böngészőben ellenőrizte: menü, Indulás, fülke, HUD.
7. A pálya-munkás után lefuttatta a 27 pályatesztet.

### Override-ok, amiket a koordinátor felvett

Csak saját tömeg esetén:

- Nagyicce `458166958`
- Szilasliget váró `458862458`
- Mogyoród `481745852`, `493656706`
- Kistarcsa `688696187` (a hátsó tömb `688696186` **külön** ház, maradt)
- Kerepes `1352448581`
- Erzsébet park pavilon `787663658`
- Szabadság tér `272759457`
- Palotakert `294789164`, `272542501`
- Gödöllő tető `1073411798`, üzemi `849300780`
- Örs Sugár `69307107`, Közbiztonsági pont `1525577084`, perontető `1240693355`

Szándékosan **nincs** override:

- Cinkota `602557198`, `602557191`, `602557200`, `1001886648` — a munkás nem modellezte őket, az OSM-réteg rajzolja
- Sashalom `362724249`, Nándi `314167635`, Imre utca `987436016`, Mátyásföld alsó `1175920901` — csak kerítés/felirat, a tömeg az épületrétegé
- Örs Árkád `76136941`, IKEA `40657291` — a terepréteg rajzolja
- Kórház `658672141`, `658672142` — nem lettek saját modellel kiváltva

## Amit a subagentek csináltak

A jegyzetek a munkások saját állításai: `docs/atadas/*.md`. Képes ellenőrzés a GPU-szünet után sok helyen elmaradt.

### Korábbi kör (kb. 19:30–20:15)

| Terület | Jegyzet | Eredmény |
|---|---|---|
| Szimuláció | `docs/atadas/sim.md` | Valódi fizika, 23 kontaktor, Knorr D2, ajtók, automata 46–50 perc, forgalom a `timetable.json`-ból, `sim.crossing()`. A próbaváltozat le van váltva. |
| MXA | `docs/atadas/mxa.md` | Külső, utastér, LOD, ajtók, áramszedő. Korábbi mérföldkő, ebben a körben főleg megmaradt. |
| Fülke | `docs/atadas/fulke.md` | Megvilágítás, hátsó rés, szék, Knorr javítva. Modell: `public/models/cab.*`. |
| Megállókészlet | `docs/atadas/megallo_kit.md` | `src/stations/kit/`: peron, váró, tábla, pad, kuka, lámpa, korlát. |

### Swarm (kb. 20:15–21:27)

| Munkás | Fájlok | Kész | Nem kész / gyenge |
|---|---|---|---|
| Terep | `src/world/layers/env/*`, `docs/atadas/terep.md` | Palotakert rövid panelfal ablakos; 4+ szint / `roof:shape=flat` → lapos tető; garden_centre nem üzletportál; átjáró GAP 2,7 m; buszmegálló + reklám első változat | Palotakert színe szürkébb a fotónál; buszfelirat nincs; Palotakert r7 buszkép a szünet miatt kimaradt |
| Pálya | `src/world/layers/track*.ts`, `docs/atadas/palya.md` | Átjáró `clusterCrossings`; Cinkota vakvágány horgony; Rákos-patak mellvéd; Gödöllő faalj. Tesztek 27/27 | k-kör képei (`out/palya/k.json`) nem futottak, a javítás látványa nincs ellenőrizve |
| Render | `chunks.ts`, `pbr.ts`, `lights.ts`, `docs/atadas/render.md`, `docs/TELJESITMENY.md` | Nappali lámpaciklus kihagyva; `HEV_STOCHASTIC` bekötve, 56 m-en belül | p95 fülke 19,5 ms / külső 18,0 ms, cél 16,7. `--full` bench nem futott. Reggeli fülke túlexponált. A jelentett `out/render/km1_*.png` a koordinátori ellenőrzéskor nem volt a lemezen |
| Élet | `src/render/dyn/people.ts`, `cars.ts`, `mdl/life.ts`, `mat/life.ts`, `tests/life.test.ts`, `docs/atadas/elet.md` | Utas 2–4/peron, autók OSM-úton, záráskor megállnak. Sorompó képen: km 13,3 csak fény, Ostoros félsorompó | A library bekötés a munkás után történt. Közeli peronkép utasokkal a bekötés után nincs. Beszállás nincs. Autó egyszerű doboz |
| Fotó | `reference/photos/**`, `docs/osszevetes/spec/00–19.json`, `docs/atadas/foto.md` | 470 megállókép. Örs 57. Szentjakab 14 használható 2023-as kép | Szilasliget csak 10. Szabadság tér 50 kép, mind falfestmény. Compare 01–19 és 4K nem futott. Örs első compare kamerája rossz volt |
| Örs | `s00_ors.ts`, `docs/atadas/megallo_00.md` | Középperon, V-tető, 3. vágány, felüljáró, Sugár, rendőrkonténer | 3. kör / compare / 4K kimaradt. Névtábla javítás képen nincs ellenőrizve |
| Rákosfalva, Nagyicce | `s01`, `s02`, `megallo_01.md` | Saját peron, váró, Nagyicce ház | compare / 4K kimaradt |
| Sashalom–Mátyásföld alsó | `s03`–`s06`, `megallo_03.md` | Peron, váró, tábla, jellegzetes kerítés/feszület | Házak tömege OSM. 3. kör / 4K kimaradt. Compare képek: `out/m03/compare/` |
| Cinkota, Ilonatelep | `s07`, `s08`, `megallo_07.md` | 3 illetve 2 peron, 1,55 m | Cinkota épületek OSM-en maradtak. compare / 4K kimaradt |
| Kórház–Kerepes | `s09`–`s12`, `megallo_09.md` | Peron külső oldalon, kórházi aluljáró, kistarcsai és kerepesi ház | 3. kör / 4K / compare kimaradt |
| Szilasliget–Szentjakab | `s13`–`s15`, `megallo_13.md` | Saját peron; Mogyoród ház; Szentjakab fotó alapján | 4K kimaradt. Mogyoród áramátalakító nincs modellezve |
| Gödöllő 16–19 | `s16`–`s19`, `megallo_16.md` | Saját peron, Palotakert ház+rom, Gödöllő tető | Palotakert 2. kör kamerája elnézte a házat. Üvegcsarnok OSM-id nélkül nincs. 4K kimaradt |

Közös minta a megállóknál: peronél jellemzően 1,55 m (C), magasság 0,30 m (C), Gödöllőn OSM szerint 0,40 m. Sok homlokzat B/C.

## Vezérlés (a felhasználónak már elhangzott)

- Ajtó zár: `K`. Rugóerőtárolós fék: `P`. Knorr oldás Menet felé: `T`. Villa előre: `D`. Menetgomb tartva: `W`.
- Fék: `S` menet ki, `F`/`R` villamos, `G`/`T` Knorr. Gyorsfék: `Backspace` (Knorr 12).
- Gyorsfék oldás: `T`, amíg Knorr = Menet (1), és `cyl` < 0,35 bar.

## Következő lépések (javaslat)

1. Olvasd: `PROMPT.md`, `reference/ADATLAP.md`, `docs/ARCHITEKTURA.md`, `docs/MUNKAREND.md`, ez a fájl, `docs/atadas/*.md`.
2. `git status`, `npx tsc --noEmit`, `npx vitest run`. A 19:30-as 59 teszt óta új tesztek: `sim`, `life`, `stations_fallback`, `track_extra`.
3. GPU-s shot/compare/4K/bench **csak** ha a felhasználó engedi. Előtte töröld vagy nevezd át az `out/.pause-gpu`-t. Utána tedd vissza, ha a gép terhelése számít.
4. Helyi játék: `npm run dev`. Vercel újradeploy, ha a 21:10 utáni bekötés is kell: `npx vercel deploy --prod --yes --project hev-h8`.
5. Ellenőrizd képen: átjáró klaszter, Cinkota horgony, Mogyoród peron nem fedi a vágányt, Örs névtábla, utasok a peronon, override után nincs dupla ház.
6. 60 FPS: `docs/TELJESITMENY.md`. Teljes vonalas bench még soha nem futott tiszta gépen.
7. Hiányzik többek között: beszálló utas, jobb autómodell, Szabadság tér peronfotó, README, hang bekötése (`game.ts` `onMute` még üres stub), 5. mérföldkő független ellenőr.

## Szabályok, amik nem változtak

- `tests/track.test.ts` határait ne lazítsd.
- Koordinátor fájlok: `src/core/types.ts`, `src/sim/contract.ts`, `src/world/context.ts`, `src/world/layers.ts`, `src/app/game.ts`. A swarm alatt a koordinátor ezek közül a `game.ts`-t és a megálló registry/overrides/library bekötést kezelte.
- Google Maps / Street View / 3D Tiles tilos.
- Munkavezeték: `net.contactHeight(km)`.
- Ütközőbak a pályarétegé.
- Becslés = C, ne add el ténynek.
