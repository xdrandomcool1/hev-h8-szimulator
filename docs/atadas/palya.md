# Átadás: PÁLYA-munkás (`palya`)
Állapot: 2026-12-26, 3. képkör után. Eredeti megbízás saját fájljai: tools/data/track.ts, src/core/track.ts, src/world/layers/track*.ts, src/render/{mat,mdl}/track.ts, src/render/dyn/crossings.ts, public/tex/track, tools/tex/track.ts, tests/track_extra.test.ts.

## Kész (adat, tesztelve)
- `tools/data/track.ts`: nyomvonal (sávos belsőpontos QP, OSM ±0,45 m), hossz-szelvény, túlemelés, sebesség, 79 mellékvágány-lánc, 97 kitérő, átjárók. `tests/track.test.ts`: 19/19 zöld volt az utolsó futáskor (utána csak a MÁV-híd vágánya került +6,35 → +6,9 m-re, és új átjárócímkék jöttek: újra futtatandó).
- track.json bővítmény (`TrackExtra`, src/core/track.ts): `chains`, `turnouts`, `unders`, `beneath`; futásidőben `net.chains`, `net.turnouts`, `net.contactHeight(km)` (munkavezeték magassága, az áramszedőhöz is).
- `tests/track_extra.test.ts` (4 teszt: kitérőcsatlakozás, lapirány/NaN/építési idő, ágyazat, oszlop az űrszelvényben): zöld, a track.test.ts-szel együtt 23/23.
- Első képkör megnézve (out/palya/a_*.png: Örs, 0,9 km, MÁV-híd): sín, alj, leerősítés, ágyazat, oszlop, keretállás, vezeték, V-függesztő, rácsos híd rendben látszik.
## Megírva, lefut, de LÁTVÁNYBAN CSAK RÉSZBEN ELLENŐRIZVE
- `src/world/layers/track_plan.ts` közös terv (darabolás, kitérő-mértan, támaszok) · `track.ts` sín, ágyazat, alj, kitérő · `track_cat.ts` felsővezeték · `track_cross.ts` átjáróburkolat, labirintkorlát · `track_bridge.ts` hidak, MÁV rácsos híd · `track_signs.ts` jelzők, táblák, hektométer, ütközőbakok.
- `src/render/dyn/crossings.ts` (fénysorompó, félsorompó, Andráskereszt); a `sim.crossing()` alapváltozata mindig nyitott állapotot ad.
- Textúrák: `node tools/tex/track.ts` → public/tex/track (ballast, wood, rail): előnézeten jó.
- Mérve Node-ban: terv 154 ms, darabonként 20–200 ms (cél < 400); darabonként 33–217 e háromszög minden LOD-dal együtt.
## Félbehagyva / ismert hibák
- 3. képkör megnézve (out/palya/c_*.png): a félsorompó lezárása kézzel felülírt `sim.crossing`-gal működik; keresztezési csúcs, M0 terelősínek, középoszlop, gödöllői bak rendben. Tesztek utána is 23/23.
- Hiányzik: képpár a fotókkal azonos nézőpontból; Rákos-/Szilas-patak hídjai, kis átereszek, labirintkorlátok, gyalogátkelők és a hátsó fényjelzők közeli képe; csak a pályaréteg keretmérése; bench.
- Az „új” (2026-os) betonalj szakasza 5,53–6,15 km-re van véve (C).
- 2. képkör megnézve (out/palya/b_*.png, 12 hely): ütközőbak, Cinkota kitérői, középoszlopos vonal, Mogyoród íve, M0/M31, Gödöllő, sorompó: hihető. Mért teljes jelenet: 0,06–0,27 M háromszög, 17–43 hívás (terep+út+pálya).
- **Útátjáróknál az út- és járdaréteg (terep-munkás, roads) a sínek FÖLÉ rajzol** (Ostoros út, Örs): a sín elvész. Kérés: a vágánytengelytől 2,7 m-en belül az út ne épüljön meg, vagy legyen a sínkorona alatt ≥ 3 cm-rel; a burkolatot itt a track_cross.ts adja.
- Néhány vakvágány végén a vezeték a semmiben végződik (pl. Cinkota, 6,54 km): track_cat.ts `wires(…, null, tail)`, oda horgonyoszlop kell.
- A képek sötétek: ez a megjelenítés (expozíció), nem a pálya anyaga.
- MÁV 25 kV felsővezeték nincs; a kocsiszín vágányain csak ritka oszlop; a kimaradt peronvégi jelzések.
- A megbízás néhány helye téves volt, az OSM szerint: 5,65 = Sarjú út (nem Körvasút); a MÁV-híd 1,48 km-nél megy a HÉV FÖLÖTT; 5,9 és 12,15 = Szilas-patak; 7,5 = Magtár utca; 9,0 = M0; 9,55 közúti felüljáró a HÉV fölött (terep-munkás); 18,85 névtelen út; M31 = 20,49; 23,6 = Rákos-patak. A 13,23 és 14,40 km-es hidak alatt az OSM-ben nincs semmi.
## Következő lépések
1. `npx vitest run tests/track.test.ts`, majd képek (lent), nézd meg őket.
2. Ellenőrizd: lapok iránya (hidak `boxP`, `loft`), oszlopok helye, vezetékek, kitérő könyöksínjei, lebegő/süllyedő elemek, átjárórámpa.
3. Legalább 3 javítókör, 8 hely: Örs, Rákosfalva, MÁV-híd 1,48, Cinkota 6,15–6,6, M0 9,0, Mogyoród 16,9–17,5, M31 20,49, Gödöllő; össze: reference/photos (30_line_general, 07, 08, 12, 14, 18, 19).
4. Keret mérése (≤ 700 e háromszög, ≤ 60 hívás).
## Tanulságok
- `box`-ot/`loft`-ot balról jobbra adott profillal kell hívni (felfelé néző lap). A sín u-ja atlaszhely, nem méter.
- A kitérő gyerekvágányát a szülő tengelyén kell bevezetni (`lead`), különben törik a csatlakozás.
- track.json-ban a magasság 5, az x/y 4 tizedes: durvább kerekítéssel bukik az emelkedő- és irányteszt.
- A terep (ground.ts) az `aux` magasságát követi, ezért a hídon futó MÁV-utak szándékosan hiányoznak az `aux`-ból.
## Parancsok (Mac, projektgyökér)
`npm run -s data` · `npx vitest run tests/track.test.ts` · `node out/palya/time.ts [l0,l12]` (építési idő) · `npm run -s shot -- out/palya/a.json out/palya --q "layers=terrain,track"` (háttérben, sorban áll) · fotótabló: `node out/palya/s.mjs ki.jpg <oszlop> <szélesség> <képek>`
## PONTOSSAG
| Elem | Szint | Forrás |
|---|---|---|
| Vágánytengely, hossz (24 711 / 24 706 m) | A | OSM, ±0,46 m; ívalak simítva |
| Kitérők, vágányhálózat, átjárók helye | A | OSM; kitérősugár C |
| Hossz-szelvény | C | Copernicus GLO-30 alsó burkolója, ≤ 34,2 ‰, R ≥ 1600 m; Örs 120,2 / tető 268,8 / Gödöllő 209,4 m |
| Túlemelés | C | egyensúlyi érték 60 %-a, max. 110 mm |
| Sebesség | A/C | OSM-címke; címkézetlen 60; becsült: Cinkota 40, éles ívek 30–50; eltérő címkénél a szigorúbb (Mogyoród, 13,47–13,75: 40) |
| Oszloptípus, karok, keretállás | B | állomási fotók; méret arányból |
| Oszlophely | A/C | OSM: 0,14–0,35, 13,86–14,59, 23,7–24,7 km; másutt becsült |
| Munkavezeték 5,65 m (átjárónál 5,9, MÁV-híd alatt 5,2) | C | fotóarány |
| M0-híd, MÁV rácsos híd | B | fotók; a többi híd C |
| Sorompó/fényjelző típusa | A/C | OSM-címke, ennek híján becslés |
| Hektométertábla helye / alakja | A / C | OSM milestone; +7,95 km |
