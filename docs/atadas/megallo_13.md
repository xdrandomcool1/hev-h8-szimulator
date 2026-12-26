# Átadás: megálló 13–15 (Szilasliget, Mogyoród, Szentjakab)

Dátum: 2026-12-26. Munkás: m13. Saját fájlok: `src/stations/s13_szilasliget.ts`, `s14_mogyorod.ts`, `s15_szentjakab.ts`, `out/m13/**`, ez a fájl.

## Mi készült

Három saját megállómodell a tartalék helyett: OSM-peronél mentén, vágánytengelytől ≥ 1,58 m-re, aszfalt peron, fehér él, sárga sáv, névtábla, pad, lámpa. Szilasligeten és Mogyoródon zöld korlát. Mogyoródon felvételi épület az OSM 481745852 alaprajzán. Szentjakabon üveges váró és kék pad a 2023-as Commons-fotók alapján.

Mogyoródon a peron **nem** fedi a vágányt: a belső él a vágánytengelytől 1,58 m (ellenőrizve: l34 legközelebbi beton/aszfalt csúcs 1,500 m). A tartalék `fallback.ts`-hez nem nyúltam.

## Overrides (koordinátornak)

A `src/stations/overrides.ts` gazdája nem ez a munkás, ezért az ID-kat csak jelzem. Amíg nincsenek felvéve, az általános épületréteg rárajzol a saját modellre (Mogyoródon sakktáblás fal a képen).

| OSM id | Megálló | Mi |
|---|---|---|
| 458862458 | Szilasliget | `amenity=shelter` váró |
| 481745852 | Mogyoród | `building=train_station`, név HÉV-állomás |
| 493656706 | Mogyoród | kis `train_station` bódé a túloldalon |

## Képek

Javítókörök: `out/m13/r1_*.png`, `r2_*.png`, `r3_*.png` (1600×1000).
Összevetés: `out/m13/compare/*.jpg`.
4K: a záró 3840×2160 kör az `out/.pause-gpu` miatt nem futott le; ha a szünet feloldódik, `out/m13/spec_4k.json`.

## tsc

`npx tsc --noEmit` — hibátlan a saját fájlokkal.

A `tests/stations_fallback.test.ts` 118 közeli csúcsot talált, mind az `l19` darabban (kb. 15,03 km), nem a 13–15 megállóban.

## PONTOSSAG

| Elem | Szint | Forrás |
|---|---|---|
| Peron OSM-azonosító, oldal, hossz | A | `stations.json` / OSM 99059825, 492092475, 99059657, 99059693, 99059775, 99059950 |
| Peronél ≥ 1,58 m a tengelytől | C | űrszelvény; Mogyoród OSM-vonala a külső él közelében van |
| Peronmagasság 0,30 m | C | ADATLAP: nincs mért adat |
| Peronszélesség 2,55–2,85 m | C | fotóarány |
| Szilasliget aszfalt, sárga sáv, zöld kerítés, pad, kuka | B | 2023-09-29 fotók |
| Szilasliget sárga váró | B/C | OSM A; kinézet 2015-ös fotó; 2023-ban nem látszik tisztán |
| Mogyoród felvételi épület alaprajz | A | OSM 481745852 |
| Mogyoród felvételi épület: krém fal, vörös nyeregtető, kémény, kék névtábla | B | 2020-05 fotó |
| Mogyoród ablakosztás | C | fotó, nem mért |
| Mogyoród íves peron, zöld korlát, névtábla | B | 2020 és 2025 fotók |
| Mogyoród áramátalakító (rózsaszín ház) | — | fotón van, OSM-azonosító nincs egyértelműen hozzárendelve, nem modelleztem |
| Szentjakab peronhely | A | OSM |
| Szentjakab névtábla, váró, kék pad, menetrend | B | 2023-09-29 Commons, `30_line_general` csoport |
| Szentjakab váró pontos mérete, peronburkolat | C | kevés / részleges fotó |
| Szentjakab állomásépület | — | a fotókon nincs; nem találtam ki |

## Fotók

- Szilasliget: `reference/photos/13_szilasliget` (10 kép).
- Mogyoród: `reference/photos/14_mogyorod`.
- Szentjakab: az ADATLAP szerint „nincs használható fotó”, és nincs `15_szentjakab` csoport. A képek a `30_line_general` alatt vannak; 14 db 2023-as kép a `reference/photos/15_szentjakab` mappába került. Ezek alapján dolgoztam, a hiányzó részleteket C-vel jelöltem. A mappába került egy Mogyoród-buszos kép is (`2020-05_326-os_busz_...`), azt figyelmen kívül hagytam.

Fotó kell: Szentjakab mindkét peron vége, váró belseje; Mogyoród áramátalakító OSM-helye; Szilasliget váró 2023 utáni állapota.

## Hiány / gyenge

- Mogyoród felvételi épület a képen még a generikus 2 szintes ház, amíg az override nincs felvéve.
- Kerítés egyszerű csőkorlát, nem háló.
- Áramátalakító nincs meg.
- 4K sorozat a GPU-szünet miatt hiányzik.
- `docs/PONTOSSAG.md` közös fájl, nem írtam.

## Szerződés

Nincs szükség types/layer módosításra. Kérés: a fenti három OSM id kerüljön az `OVERRIDDEN_BUILDINGS` tömbbe.
