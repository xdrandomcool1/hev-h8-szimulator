# Átadás: Rákosfalva és Nagyicce (`megallo_01`)

Állapot: 2026-12-26. Saját fájlok: `src/stations/s01_rakosfalva.ts`, `src/stations/s02_nagyicce.ts`, `out/m01/**`, ez a jelentés. Kit: `src/stations/kit/`. Nem módosítottam: registry, overrides, layer, fallback, más megállók, pálya, terep.

## Kész

- A tartalék buildet mindkét megállón saját modell váltja.
- Peronok az OSM-élekhez igazítva, belső él ≥ 1,55 m a vágánytengelytől (saját mérés: legközelebbi csúcs 1,55 m). Aszfalt, fehér szegély, sárga vonal (kit).
- Rákosfalva: két oldalperon, üvegváró, zöld pad, kuka, kék névtábla, menetrend, palánk, gyalogátkelőnél figyelmeztető tábla. Az Örs felőli gyalogátkelőnél (km 1029,4) a peron megszakad.
- Nagyicce: A peron (észak), B peron két OSM-szakaszban, palánk a B oldalon, háló az A oldalon, konzolos váró a B peronon az átkelő közelében, névtáblák. Állomásépület az OSM 458166958 alaprajzán, oszlopos tornác, kék „Nagyicce” tábla, aszfalt előtér.

## Mérés / nézet

- OSM peronélek `public/data/stations.json`: Rákosfalva 99059681 (befelé vágány, külső él 3,3–4,0 m), 99059794 (kifelé, belső él 1,35–2,59 m). Nagyicce 99059904 (belső 1,78–2,04 m), 99059802 és 119958877 (külső 4,2–5,2 m).
- Vágánytáv a megállóknál ~3,1–3,3 m (nem a vonali 4,45 m medián).
- Fotók: `reference/photos/01_rakosfalva`, `02_nagyicce` (Commons, `tools/fetch_photos.py 16 80 01_ 02_`). 1960-as Fortepan és a Rákos-patak híd képe nem a mai megálló.
- Képekörök: `out/m01/r1_*.png`, `r2_*.png`, `r3_*.png`.
- 3 javítókör képei megvannak (`r1`–`r3`).
- `node tools/compare.ts out/m01/compare_r3.json out/m01` és a 4K (`out/m01/k4.json`, `--w 3840 --h 2160`) a jelentéskor nem futott le: `out/.pause-gpu` miatt a böngészős eszköz `exit 2`-vel kilép. A spec fájlok készen állnak.

## PONTOSSAG

| elem | A/B/C | forrás |
|---|---|---|
| Peronélek, hossz, oldal | A | OSM 99059681, 99059794, 99059802, 99059904, 119958877 |
| Peronél ≥ 1,55 m a tengelytől | C | űrszelvény + tartalék-teszt küszöb |
| Peronmagasság 0,30 m | C | kit; ADATLAP: nincs mért adat |
| Aszfalt, fehér szegély, sárga vonal | B | 2023-as megállófotók |
| Palánk / háló | B | Rákosfalva palánk, Nagyicce B palánk, A oldal háló; magasság C |
| Üvegváró, pad, kuka, névtábla | B/C | fotó + kit méretek |
| Nagyicce épület alaprajz | A | OSM 458166958 |
| Épület magasság, oszlop, tetőkinyúlás, ablakosztás | B/C | fotó 2, 3, 4, 7, 11 |
| Előtér burkolat | B | fotó 7, 11 |
| Gyalogátkelő helye | A | OSM crossing km 1029,4 és 2339,5 |

## Overrides-ba javasolt OSM épület

- **458166958** — Nagyicce megálló épülete. Az általános épületréteg szürke tömegként kirajzolja (12 m-re van a vágánytól, a 3 m-es skip nem fogja). A saját modell csak override után látszik tisztán.

Rákosfalván nincs saját állomásépület.

## Fotó / hiány

- Peronmagasság továbbra is C.
- Nagyicce épület fotói ferdék / takartak; a hátsó homlokzat és a tető pontos hajlásszöge gyenge.
- A Kerepesi út / Veres Péter út burkolata a terep-rétegé, nem a megállóé.
- `tests/stations_fallback.test.ts` a `concrete` anyagot nézi; a kit `st_concrete`-et használ. A teszt bukása más megállók `concrete` peronjaitól jöhet — a saját csúcsaim 1,55 m-en kívül vannak.
- Override-ot a koordinátor írja; addig Nagyiccén kettős épület látszik.

## Parancsok

`npx tsc --noEmit` · `npm run -s shot -- out/m01/r3.json out/m01 --w 1600 --h 1000` · `node tools/compare.ts out/m01/compare_r3.json out/m01` · 4K: `npm run -s shot -- out/m01/k4.json out/m01 --w 3840 --h 2160`
