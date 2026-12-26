# Átadás: Cinkota és Ilonatelep (megálló 7–8)

Állapot: 2026-12-26. A tartalék (`fallbackStation`) le van cserélve.

## Fájlok

- `src/stations/s07_cinkota.ts` — három OSM-peron a fő- és a kihúzóvágányok közötti résben, névtábla, peronszám, menetrend, pad, kuka, lámpa, hálós kerítés, Vigyázz-tábla.
- `src/stations/s08_ilonatelep.ts` — két keskeny oldalperon a töltésen, zöld csőkorlát, A-peron üveges várója, lépcsők, H- és A/B-tábla.
- Képek: `out/m07/cink_*.png`, `out/m07/ilon_*.png` (három javítókör).
- Összevetés-spec: `out/m07/compare.json`. 4K-spec: `out/m07/spec4k.json`.
- A compare és a 4K a jelentéskor nem futott le: `out/.pause-gpu` miatt a böngészős eszköz `exit 2`-vel kilép.

A kocsiszín vágányait és a kitérőket nem építettem újra.

## Peron

Cinkotán a három OSM-él (99059714, 99059890, 99059665) nem egyszerű oldalperon: a kihúzók és a két fővágány között fut. A peron a két legközelebbi vágány közötti résbe kerül, mindkét síntől legalább 1,55 m-re. Mért legkisebb távolság a fő- és mellékvágányoktól: 1,55 m.

Ilonatelepen A: kifelé bal, s 7515–7623; B: befelé bal. Szélesség 2,25 m (B: fotó). Magasság 0,30 m (C).

## Overrides (a koordinátornak)

`src/stations/overrides.ts` jelenleg üres; ehhez a fájlhoz nem nyúltam. Ha saját tömeg kell az OSM-ház helyett:

| OSM | szerep |
|---|---|
| 602557198 | Cinkota felvételi épület, kontytető |
| 602557191 | nyári váró / waiting_room |
| 602557200 | szolgálati bódé |
| 1001886648 | kisebb épület a bódé mellett |

Most ezeket az általános épületréteg rajzolja. Saját másolat duplázna.

## PONTOSSAG

| elem | A/B/C | forrás |
|---|---|---|
| Cinkota peronélek, 3 peron | A | OSM 99059714 / 99059890 / 99059665, `stations.json` |
| Cinkota peron a vágányközben | B | 2023-as Commons-fotók + OSM-él a sínek között |
| Cinkota aszfalt, fehér szegély | B | 2023-10-02, 2023-07-20 fotók |
| Cinkota 1./3./4. PERON felirat | B | felsővezeték-táblák a 2023-as fotókon |
| Cinkota névtábla kék | B | 2023-08-22 fotó |
| Ilonatelep két oldalperon | A | OSM 99059636 / 99059899 |
| Ilonatelep keskeny aszfalt, fehér + sárga vonal | B | 2019 és 2023 fotók |
| Ilonatelep zöld csőkorlát | B | 2017–2023 fotók |
| Ilonatelep A váró, B pad | B | OSM shelter/bench + fotó |
| Ilonatelep lépcső Magtár / Szabadföld felé | B | 2019-es fotók; méret C |
| Peronmagasság 0,30 m | C | ADATLAP: nincs mért adat |
| Váró, pad, lámpa, lépcső mérete | C | fotóarány |

## Fotó

Commons: `07_cinkota`, `08_ilonatelep`. Google nem volt használva.

Kívánság: Cinkota peronszélesség mérőszalaggal; Ilonatelep váró közeli képe; lépcsőfokok száma.

## Gyenge / hiány

- Cinkota peronjai a kihúzók miatt keskenyek; ez a vágánygeometria következménye.
- Felvételi épület saját modellje overrides nélkül nem került be.
- Ilonatelepi lépcső a rézsűre ül, a híd a pályarétegé.
- `tests/stations_fallback.test.ts` 0,39 m-es hibája nem ezekből a fájlokból jön: a teszt csak `concrete` anyagot néz, itt `st_concrete` / `st_asphalt` van.

## tsc

`npx tsc --noEmit` tiszta a leadáskor.
