# Átadás: élő környezet (`elet`)

Állapot: 2026-12-26. A modulok megvannak, a játék **még nem tölti be** őket, amíg a koordinátor be nem köti.

## Bekötési kérés (elsődleges)

A `src/render/library.ts`-be (vagy a `mat/track.ts` mintájára egy már importált fájlba) kellenek:

```ts
import './dyn/people.ts';
import './dyn/cars.ts';
```

A `people.ts` és a `cars.ts` behúzza a `mat/life.ts` és `mdl/life.ts` fájlokat. A `library.ts`-t és a `mat/track.ts`-t ez a munkás nem írta.

`MainData` / `DynWorld` jelenleg nem ad OSM-et. Az autók a böngészőben a `data/osm.json`-t töltik. Opcionális későbbi szerződés: `osm` a `MainData`-ban, hogy ne kelljen második fetch.

Ideiglenes shot-bekötés (amíg a library nincs kész): `out/elet/elet4.json` evalja `g.dyn.defs`-hez fűzi a két réteget. Indítás: `node tools/shot.ts out/elet/elet4.json out/elet --q "station=12"`.

## Kész

- `src/render/dyn/people.ts`: megállónként néhány várakozó a peronon, gyalogátkelőn legfeljebb egy; `rng.ts`; vonat 95 m-en belül a peron széle felé; ajtónyitáskor a peronon marad.
- `src/render/dyn/cars.ts`: OSM-utak a pálya 160 m-es sávjában, jobb oldali sáv; zárt vagy figyelmeztető `sim.crossing()` előtt megáll. Parkoló autók érintetlenek (`props.ts`).
- `src/render/mdl/life.ts`, `src/render/mat/life.ts`: példányos gyalogos (96 △) és autó (244 △).
- `tests/life.test.ts`: 5/5 zöld. `npx tsc --noEmit` hibátlan.

Keret: 162 gyalogos × 96 + 72 autó × 244 ≈ 33 ezer háromszög, 2 InstancedMesh (+ az autó árnyéka). A 40 ezer / 8 hívás kereten belül.

## Sorompó mérése (csak olvasás)

Node, 14:00, kifelé: `sim.crossing` nyitva, a vonat közeledésére warning + barrier→1 (km 13,3 node 1145943498 / 3335240238; Ostoros 4090486483). Hajnali mintán nyitva marad. A szimuláció **nem** ragadt nyitva.

Képek (`crossings.ts` már be van kötve):

| Kép | Mit láttam |
|---|---|
| `out/elet/km133_nyitva.png` | km 13,3 Sólyom / Mogyoródi út: fénysorompó, OSM `crossing:barrier=no`, kar nincs. Fehér fény. HUD 0 km/h, Kerepes. |
| `out/elet/km133_zarva.png` | Ugyanaz a kamera, vonat közeledik (37 km/h, Szilasliget): vörös fény világít. |
| `out/elet/ostoros_nyitva.png` | Ostoros út km 6,56: félsorompó **fent**, fény nem vörös. |
| `out/elet/ostoros_zarva.png` | Ugyanott, vonat közeledik (35 km/h): kar **lent**, vörös fény. A megjelenítés követi a `sim.crossing()` állapotot. |

## Élet-réteg képei

A modul nincs a library-ben; a képek eval-bekötéssel készültek.

- `out/elet/solyom_auto_kozel.png`, `solyom_auto_zarva.png`: kék, dobozos autó a Sólyom utcán. Nyitott állapotban a lámpa nem vörös; záráskor vörös. Az autó a két képen ugyanott állt (a shot freeze miatt `dt=0`, Node-teszt igazolja a megállást).
- `out/elet/kerepes_peron_utas.png`: Kerepes peron, helyes sínkorona-magasság (~201 m). Ezen a közeli képen utas **nem látszott**. A láthatósági vágás a lebegő origóhoz volt kötve (induláskor 0,0), ez javítva: minden példány kikerül. A GPU-s shot ezután `out/.pause-gpu` miatt nem futtatható; a koordinátor kösse be és fotózza újra: `out/elet/elet4.json`.

## PONTOSSAG

| Elem | Szint | Forrás |
|---|---|---|
| Átjáró helye, OSM csomópont, km 13,314 | A | `track.json` |
| km 13,3 biztosítás: fény, kar nélkül | A | OSM `crossing:light=yes`, `crossing:barrier=no` |
| Ostoros félsorompó | A | OSM `crossing:barrier=half` |
| Út geometria, sáv | A | OSM ways |
| Jobb oldali közúti rend | A | HU közlekedés |
| Peron teteje sín + 0,30 m | C | `stations/fallback.ts`; HÉV-peronmagasság nincs az ADATLAP-on |
| Gyalogos 1,70 m, ruha, létszám 2–4 / peron | C | Kerepes-fotó: néhány várakozó, nem tömeg |
| Autó 4,2×1,76 m, sebesség | C | szokásos személyautó; OSM maxspeed ha van |
| Megállás a sorompó előtt 9 m | C | becslés |
| Gyalogos a gyalogátkelőn | C | OSM foot crossing helye A, a viselkedés C |

## Fotó kell

- Peronon várakozó utasok (Kerepes / Szilasliget), nem csak a szerelvény.
- Mozgó közúti forgalom egy H8-as átjárónál, nyitott és zárt állapotban.
- Km 13,3: a fényjelző állása vonat érkezésekor.

## Hiány / gyenge

- Az utasok közeli, helyes magasságú képe nem igazolta a megjelenést; újrafotózás kell bekötés után.
- Az autómodell egyszerű doboz; a terep `env_car` részletesebb, de az a parkolóké.
- Beszállás nincs (a feladat nem kérte).
- OSM fetch: ha a `data/osm.json` nem elérhető, nincs mozgó autó.

## Szerződés

- Kötelező: `library.ts` importálja `dyn/people.ts` és `dyn/cars.ts`.
- Opcionális: `MainData.osm`.
- `src/sim/**`, `crossings.ts`, `props.ts` érintetlen.
