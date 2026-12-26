# Átadás: közös megállókészlet (`kit`)

Állapot: 2026-12-26, 3. képkör után. A kit használható. A `sNN_*.ts` fájlokhoz a kit-munkás nem nyúlt; több megálló-munkás már importálja a kitet (pl. Rákosfalva).

Örs-szerű kijelző **nincs** a kitben (az Örs-munkásé).

## Import

```ts
import {
  kitPlatforms, kitPlatformStrip, kitNameSign, kitTimetable,
  kitShelter, kitBench, kitBin, kitLamp, kitRailing,
  kitFrame, PLATFORM_H,
} from './kit/index.ts';
```

Minden függvény `StationInput`-ot kap (`station`, `km`, `world`, `b`, `signs`, `chunk`). A pályakeret: `TrackPath.frame` — X jobbra, Y fel, −Z előre, origó a sínkoronán.

## API

### Peron

```ts
kitPlatforms(i, { surface: 'asphalt', tactile: false, yellow: true, white: true, height: PLATFORM_H });
kitPlatformStrip(i, { s0: km - 60, s1: km + 60, latInner: 1.55, latOuter: 4.6, surface: 'paver', tactile: true });
```

- `surface`: `'asphalt'` (köztes megállók, B) · `'paver'` (Örs, Gödöllő térkő, B) · `'concrete'`
- `kitPlatforms`: OSM `station.platforms[].poly`, a tartalék gyűrűképzésével (él → 3 m-es sáv, zárt sokszög vágva)
- alap: fehér szegély + sárga vonal bekapcsolva (B: Rákosfalva, Sashalom, Nagyicce, Szilasliget); taktilis **ki**, mert a legtöbb OSM-peron `tactile_paving=no`. Gödöllőn kapcsold be.
- peronmagasság alap `PLATFORM_H = 0,30` m a sínkorona felett (C)

### Berendezés

`KitPlace`: `{ path?, s, lateral, up?, yaw? }`. `path` alapja `world.track.out`. `up` alapja `PLATFORM_H`. A pad, váró, tábla, lámpa −Z tengelye a vágány felé fordul.

| Függvény | Modell / megjegyzés |
|---|---|
| `kitNameSign(i, place & { name? })` | kék HÉV tábla + feliratatlasz; `name` alapja `station.name` |
| `kitTimetable(i, place & { title? })` | menetrendi vitrin |
| `kitShelter(i, place & { type: 'glass' \| 'canopy' })` | `glass`: Rákosfalva-szerű üveges váró (B/C); `canopy`: nyitott féltető (C) |
| `kitBench(i, place & { kind?: 'green' \| 'dark' })` | zöld: Rákosfalva/Nagyicce; sötét: Szilasliget |
| `kitBin(i, place)` | zöld kuka |
| `kitLamp(i, place)` | peronlámpa, éjjel fényforrás (`st_lamp`) |
| `kitRailing(i, { s0, s1, lateral, kind?: 'green'\|'mesh'\|'palisade', height?, up?, path? })` | zöld cső: Örs; palánk: Rákosfalva; háló: Sashalom/Szilasliget |

Alacsony szint: `kitFrame(i, place)` → `Matrix4`; `place(i, place, fn, faceTrack?)`; `i.b.with(frame, …)` és `i.b.inst(...)`.

Anyagkulcsok: `st_asphalt`, `st_paver`, `st_concrete`, `st_tactile`, `st_paint`, `st_metal`, `st_glass`, `st_glass_dark`, `st_blue`, `st_lamp`, `st_wood`, `st_bin`.
Modellkulcsok: `st_bench_green`, `st_bench_dark`, `st_bin`, `st_lamp`, `st_sign`, `st_timetable`, `st_shelter_glass`, `st_shelter_canopy`.

## Minta egy tipikus oldalperonos megállóra

A megálló saját `sNN_*.ts` fájljába (ezt a kit-munkás **nem** írja át):

```ts
import type { StationDef } from './types.ts';
import { kitPlatforms, kitNameSign, kitTimetable, kitShelter, kitBench, kitBin, kitLamp, kitRailing, PLATFORM_H } from './kit/index.ts';

export const station: StationDef = {
  index: 1,
  build(i) {
    kitPlatforms(i, { surface: 'asphalt', yellow: true, tactile: false });
    const path = i.world.track.out, km = i.km;
    kitNameSign(i, { path, s: km - 8, lateral: 4.3 });
    kitTimetable(i, { path, s: km - 4, lateral: 4.3 });
    kitShelter(i, { path, s: km + 6, lateral: 4.0, type: 'glass' });
    kitBench(i, { path, s: km + 6, lateral: 4.0, kind: 'green' });
    kitBin(i, { path, s: km + 10, lateral: 4.4 });
    kitLamp(i, { path, s: km - 18, lateral: 4.6 });
    kitLamp(i, { path, s: km + 18, lateral: 4.6 });
    kitRailing(i, { path, s0: km - 50, s1: km + 50, lateral: 4.7, kind: 'palisade', up: PLATFORM_H });
  },
};
```

A `lateral` értékét a saját peron OSM-éléhez igazítsd (`edgeOffset`). A túloldali peronhoz `lateral` előjele a vágánykeret szerint: + jobbra.

## Anyag, textúra, példány

- `src/render/mat/stations.ts`, `src/render/mdl/stations.ts`
- `public/tex/stations/` — `node out/kit/make_tex.ts` (paver, tactile, asphalt)
- Textúra fotóból nem készült, credits nem kellenek

## Bekötés

A játék a `registry.ts` → `sNN.build` úton épít. A kit-munkás a `sNN` fájlokat nem írta át. Rákosfalva már a kitet hívja: képek `out/kit/r3_*.png`. A tartalék csak ott fut, ahol a megálló még nem épít saját modellt.

## PONTOSSAG

| Elem | Szint | Forrás |
|---|---|---|
| Köztes peron aszfalt, fehér szegély | B | Rákosfalva, Sashalom, Cinkota, Kistarcsa, Szilasliget fotók |
| Sárga biztonsági vonal | B | Rákosfalva, Sashalom, Nagyicce, Szilasliget |
| Térkő burkolat | B | Örs 2023–2026, Gödöllő 2023 |
| Taktilis sáv | B | Gödöllő 2023; a köztes megállók fotóin nem látszik, OSM gyakran `no` |
| Kék névtábla, fehér felirat | B | Nagyicce, Örs |
| Üveges esőbeálló | B | Rákosfalva 2023 (üveg + sötét keret); méret C |
| Nyitott féltetős váró | C | kevés közeli fotó; egyszerű fémváz |
| Zöld pad / sötét pad | B | Rákosfalva, Nagyicce / Szilasliget; méret C |
| Zöld kuka | B | Örs, Szilasliget; méret C |
| Zöld csőkorlát | B | Örs; magasság C |
| Sötét palánk / hálós kerítés | B | Rákosfalva palánk; Sashalom, Szilasliget háló |
| Peronlámpa | B | Sashalom, Rákosfalva oszlop+kar; magasság C |
| Peronmagasság 0,30 m | C | ADATLAP: nincs mért adat |
| Váró, pad, tábla, lámpa méretei | C | fotóarány |
