# Átadás: Gödöllő megállói (`megallo_16`)

Állapot: 2026-12-26. Saját fájlok: `src/stations/s16_erzsebet_park.ts`, `s17_szabadsag_ter.ts`, `s18_palotakert.ts`, `s19_godollo.ts`, `out/m16/**`, ez a jelentés. Nem módosítottam: registry, overrides, layer, fallback, más sNN, game.ts, terep, pálya. Ütközőbak Gödöllőn nincs (a pályáé). Palotakert panelházai a terepéi.

## Kész

- A tartalék buildet mind a négy megállón saját modell váltja. A vágány a peronélek között szabad.
- Erzsébet park: két aszfalt oldalperon, fehér szegély, sárga vonal, B-oldali üvegváró, zöld pad, kuka, lámpa, B oldalon zöld csőkorlát, A oldalon háló, A/B tábla, H-tábla, 2017-es fehér névtábla, fagyis pavilon (OSM 787663658).
- Szabadság tér: eltolt A/B aszfaltperon, B-oldali üvegváró, zöld pad, korlát, állomásépület (OSM 272759457), BKK automata, aluljárólépcsők az OSM lépcsővonalakon.
- Palotakert: íves aszfaltperonok, állomásépület nyeregtetővel és „GÖDÖLLŐ PALOTAKERT” táblával (OSM 294789164), kocsiszín-rom nyílásokkal (OSM 272542501). Jobb oldali berendezés a befelé vágányhoz kötve az ív miatt.
- Gödöllő: zárt OSM-peron (1073411779), térkő, taktilis + sárga + vörös szegély, fehér perontető sötét oszlopokkal (1073411798), 11/12 és MÁV–HÉV tábla, pad, kuka, jegyautomata, üzemi épület (849300780). Magasság 0,40 m (OSM).

## Mérés / nézet

- Saját űrszelvény (`out/m16/clear.ts`): s16 hit 0 worst 1,78 m; s17 hit 0 worst 1,55 m; s18 hit 0 worst 1,46 m; s19 hit 0 worst 1,55 m.
- `npx tsc --noEmit`: hibátlan a saját fájlok után.
- Fotók: `reference/photos/16_erzsebet_park`, `17_szabadsag_ter`, `18_palotakert`, `19_godollo`. Commons: `python3 tools/fetch_photos.py`. Szabadság tér Commons-képei zömmel az aluljáró falfestményei; a peronról nincs közeli szabad fotó.
- Képekörök: `out/m16/r1_*.png`, `out/m16/r2_*.png`. A 3. kör, a compare és a 4K az `out/.pause-gpu` miatt a jelentés írásakor még vár.
- Compare spec: `out/m16/compare.json`. 4K spec: `out/m16/spec4k.json` (`--w 3840 --h 2160`).

## PONTOSSAG

| elem | A/B/C | forrás |
|---|---|---|
| Peronélek, oldal, hossz, shelter/ref | A | OSM 99059621, 99059784, 99059792, 789059398, 99059648, 99059854, 99059915, 1073411779 |
| Gödöllő peronmagasság 0,40 m | A | OSM height=0.4 |
| Köztes peronmagasság 0,30 m | C | kit; ADATLAP: nincs mért adat |
| Peronél ≥ 1,55 m | C | űrszelvény + tartalék küszöb |
| Aszfalt / térkő, fehér, sárga | B | 2023-as megállófotók |
| Gödöllő vörös szegély, taktilis | B | 2023-as végállomás-fotók; sávszélesség C |
| Erzsébet park váró, pad, korlát, háló, H-tábla | B | 2023-as fotók; kit méret C |
| Palotakert épület alaprajz | A | OSM 294789164 |
| Palotakert homlokzat, nyeregtető, kémény, tábla | B | 2017-es fotó; magasság C |
| Kocsiszín-rom alaprajz | A | OSM 272542501 |
| Rom magasság, nyílások | B/C | 2020/2023 fotóarány |
| Gödöllő tetőalaprajz | A | OSM 1073411798 |
| Tetőmagasság, oszlop, fehér perem | B/C | 2023-as fotóarány |
| Szabadság tér épület alaprajz | A | OSM 272759457 |
| Szabadság tér épület magasság, tető | C | nincs közeli peronfotó |
| Aluljárólépcsők vonala, fokszám | A | OSM 189525903/908/909/918 |
| Lépcső fokméret, korlát | C | fotóarány |
| Fagyis pavilon alaprajz | A | OSM 787663658 |
| Pavilon magasság | C | nincs közeli fotó |

## Fotó-kívánságlista

- Szabadság tér A és B peron, váró, állomásépület (a Commons-sorozat az aluljárót mutatja).
- Palotakert állomásépület mai homlokzata a peron felől; a 2017-es kép kopott.
- Erzsébet park B váró közelről, nappali fényben.
- Gödöllő üzemi épület és a tető vége a vágány felől, ütközőbak nélkül a saját modellhez.

## Overrides-ba javasolt OSM épület

A terep 3 m-es skipje ezeket nem mind fogja; a saját tömeg csak override után tiszta. `src/stations/overrides.ts` nincs kitöltve (tilos volt írni).

- **294789164** — Palotakert állomásépület
- **272542501** — Palotakert kocsiszín-rom
- **272759457** — Szabadság tér megállóépület
- **787663658** — Erzsébet park pavilon
- **1073411798** — Gödöllő perontető (a terep 3 m-es skipje már kihagyja)
- **849300780** — Gödöllő üzemi épület (a terep 3 m-es skipje már kihagyja)

## Hiány / gyenge

- Szabadság tér peronberendezése fotó nélkül OSM + kit; az aluljáró festése nincs modellezve.
- Palotakert rom egyszerűsített téglafal, graffiti és borostyán nélkül.
- Gödöllő üvegfalú állomásépület a fotón a peron mellett van; OSM-azonosító nélkül nem épült külön tömeg, csak a 849300780 üzemi gyűrű.
- Compare és 4K: ha a GPU-szünet megmarad, a `r2_*.png` a helyettesítő nézet.

## Szerződés

- `overrides.ts` kitöltése a fenti id-kkel a koordinátoré.
- Ütközőbak és vágányvég a pálya-munkásé; itt nem épült.
