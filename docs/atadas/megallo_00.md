# Átadás: Örs vezér tere (`megallo_00`)

Állapot: 2026-12-26. Saját fájlok: `src/stations/s00_ors.ts`, `out/ors/**`, ez a jelentés. Kit: `src/stations/kit/dims.ts`. Nem módosítottam: registry, overrides, layer, fallback, más megállók, pálya, terep. Ütközőbakot nem építettem.

## Kész

- A tartalék buildet saját modell váltja: középperon az 1. és 2. vágány között (a track.json kifelé vágánya a 2., az 1. az OSM 99016789 lánc), 3. vágány oldalperonja a Kerepesi út felől (lánc 1107072987).
- Peronél ≥ 1,55 m a tengelytől (Node-mérés: 1,549 m). Magasság a kit `PLATFORM_H` = 0,30 m.
- V-alakú tető középoszlopokkal az OSM 1240693355 tetőszakaszán (s ≈ 2–112), kék névtábla, AUTOCOM-szerű kijelző, madártüske.
- Zöld csőkorlát, térkő jellegű burkolat, fehér szegély, sárga taktilis sáv, kék vágányszámtáblák, kukák.
- Gyalogos felüljáró az OSM 85069872 + lépcsők; Sugár tömege az OSM 69307107 alaprajzán; Közbiztonsági pont az OSM 1525577084 alapján.
- Zöld rácsos oszlopokat a pályaréteg adja; a 3. vágány felől zöld kerítés készült.

## Mérés / nézet

- Fotók: `reference/photos/00_ors_vezer_tere/` — 38 helyi kép kicsinyítve (`out/ors/thumbs/`). Commons: `python3 tools/fetch_photos.py 20 90 00_ors` (13 új). Autós / nem a megállót mutató képek kihagyva.
- Vágánytáv Örsnél: 2. ↔ 1. ≈ 10,5 m; 2. ↔ 3. ≈ 4,2–4,9 m. A kifelé és befelé fővágány Örsnél egybeesik (2. vágány).
- 1. képkör: `out/ors/r1_peron_nyugat.png`, `r1_peron_kelet.png`, `r1_bak_kelet.png`, `r1_kerepesi.png`, `r1_sugar_hid.png`.
- 2. képkör: `out/ors/r2_*.png` (kamera az oszlopsorból kitéve, világosabb tető/korlát/burkolat).
- 3. kör, `node tools/compare.ts out/ors/compare3.json out/ors` és a 4K (`out/ors/shot4k.json`, `--w 3840 --h 2160`) a jelentéskor **nem futott le**: `out/.pause-gpu` miatt a böngészős eszköz `exit 2`. Spec fájlok készen: `out/ors/shot3.json`, `compare3.json`, `compare1.json`, `compare2.json`.
- `npx tsc --noEmit` zöld. Node-építés: 17 439 háromszög, 0 NaN.

## PONTOSSAG

| elem | A/B/C | forrás |
|---|---|---|
| 1., 2., 3. vágány helye | A | OSM / track.json: out=2., lánc 99016789=1., 1107072987=3. |
| Középperon és 3. peron kiterjedése | A/B | OSM 9900371, 21909513; vágányközé igazítva |
| Peronél ≥ 1,55 m | C | kit EDGE_CLEAR |
| Peronmagasság 0,30 m | C | kit; ADATLAP: nincs mért adat |
| V-tető alaprajz | A | OSM 1240693355 |
| Tető magasság, oszlopköz, V-szög | C | fotóarány; kocsi 3,30 m fölött |
| Névtábla, AUTOCOM, vágányszám | B | 2023–2026 peronfotók; méret C |
| Zöld korlát, taktilis, térkő | B | Örs fotók; méret kit / C |
| Felüljáró helye | A | OSM 85069872, 85069873, 85069875, 85069879 |
| Felüljáró magasság 5,85 m | C | fotóarány |
| Sugár alaprajz / 3 szint | A | OSM 69307107, building:levels=3 |
| Sugár magasság 12,6 m, homlokzat | C | szintek × 4,2 m; fotó: szürke tömeg, narancs sáv |
| Közbiztonsági pont | A/B | OSM 1525577084 + 2026-os fotó |
| Árkád, IKEA, villamos/busz jármű | — | nem modelleztem; OSM helyük megvan, a dobozokat a terepréteg rajzolja |

## Overrides-ba javasolt OSM épület

- **69307107** — Sugár Üzletközpont. A saját tömeg kiváltja; override nélkül duplán jelenhet meg.
- **1525577084** — Közbiztonsági pont konténer. A saját modell megrajzolja.
- **1240693355** — perontető. A 3 m-es vágányközeli skip már kihagyja; override-dal egyértelmű.

Árkád **76136941** és IKEA **40657291**: nem váltottam ki.

## Hiány / gyenge

- A 3. összevetőkör, a `compare.ts` képpárok és a 4K a GPU-szünet miatt hiányoznak.
- A névtábla a 2. kör képein még nem volt a helyén; a javítás képen nincs ellenőrizve.
- Sugár / Árkád / IKEA homlokzata egyszerű; villamos- és buszvégállomás járművei nincsenek.
- Peron alatti árnyék sötét; a tető alulnézete a fotónál zártabb.
- `stations.json` Örs peronlistája üres; a modell a vágányokból és az OSM területekből épít.

## Fotó

További közeli kép a felüljáró lépcsőjéről és a 3. vágány peronjáról segítene. Google Maps / Street View nem használható.
