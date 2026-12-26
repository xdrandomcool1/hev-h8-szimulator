# Átadás: vezetőfülke (`fulke`)

## Kész, és hol van
- Kamera-visszafejtés: `tools/cab/fit2023.py`, `fit2011.py` (Blender Pythonnal), a kész kamerák: `tools/cab/cams.json` (hely a kocsi keretében, kamera→kocsi forgatás, függőleges látószög).
- Modell: `tools/blender/cab.py` (tartalom), `cab_lib.py` (testek), `cab_out.py` (normál, fénytérkép-UV, sütés, kimenet) → `public/models/cab.json` + `cab.bin`, ~52 ezer háromszög.
- Textúra: `tools/cab/atlas.mjs` → `public/tex/cab/atlas.webp` + `tools/cab/atlas.json`; `detail.mjs` → `detail.webp`; sütött `light.webp` (R égbolt, G fülkelámpa, B műszerfény; gyökös kódolás, skála: `meta.light`).
- Futó kód: `src/cab/cab.ts` (CabView), `assets.ts` (betöltés), `material.ts` (egy PBR-shader mindenre, üveg, analitikus tükör), `logic.ts` (kattintás/húzás), `display.ts` (kijelzők). `tsc` a `src/cab`-ra hibátlan volt az utolsó futáskor.
- Önálló néző: `tools/cab/test.html`, `viewer.ts`, `shot.ts`.

- Teszt: `tests/cab.test.ts` (8/8 zöld), leírás: `docs/FULKE.md`. Képek (`out/fulke/`): `jatek_elore.png`, `jatek_pult.png` (a játékból, nappal), `osszevet_2023.jpg`, `osszevet_2011.jpg` (fotó | modell), `nezetek.jpg` (6 nézet az önálló nézőből).

## Félbehagyva, ismert hibák
- **Átlátszó rés az ajtófülke két oldalán** (`nezetek.jpg`, hátranézet): a `cab.py` `shell()` részében a DX0/DX1 oldallapok rossz irányba néznek. Javítás: `orient(quad(...), (.2, 1.9, -7.5))`, majd újrasütés. Még nincs benne a kódban.
- Négy javítókör volt, az ötödik nincs meg. Az összevető képek háttere az önálló néző egyszerű tája, nem a játéké.
- `hover()` a képernyőképes próbán nem talált semmit (a célpont vaktában volt felvéve); a `pick` a tesztben jó. A kiemelés képpel nincs igazolva.
- A `game.ts` még nem hívja a pick/hover/click/drag/release függvényeket.
- 2023-as képhez: a KK-kapcsolók díszletállása eltér, a szék kisebb és másfelé fordul, a taburett nem hámlik, az irattartó sötétebb.
- 2011-es képhez: a billenők kevésbé emelkednek ki, a lámpák fölötti táblák üresek, a szelep és a csövek sötétek, a mikrofon rövidebb.
- Felhő, fa, állomástető árnyéka nem jut be a fülkébe. A tükör peront és más vonatot nem mutat.
- Lehetséges kettőzés: egy korábbi játékbeli képen két ablaktörlő látszott (a jármű-munkásé is), a későbbin egy.
- Éjszakai kép csak az önálló nézőből van, a játékból nincs. Képkockaidő nincs mérve.

## Illesztett kamerák és méretek (kocsi kerete, m)
- 2023 (1280×960): hely (−1,280; 2,140; −8,329), yaw/pitch/roll 92,86/−32,94/3,49°, f 502 px, vfov 87,4°, rms 2,3 px. A KK-lapokra 55–58 mm jött ki, pedig a méretük szabad volt.
- 2011 (2918×2189): hely (0,007; 2,374; −7,490), 14,79/−35,53/3,06°, f 2426 px, vfov 48,6°. Műszer 74×136 mm, kapcsolóosztás 47,2 mm.
- A fenti y-ok 1,724-es pultsíkhoz tartoznak; a modellben a pult 1,710, a `cams.json` ezért 14 mm-rel lejjebb van.
- Bal pult: x −1,30…−0,575, z-ig −8,222. Középső és jobb fedél 15,1°-ban lejt a vezető felé, töréséle z −8,62; elejük z −8,170 és −8,326; jobb fedél x −0,29…0,283. Rolórudak x ±0,374. Hátfal kb. z −7,65, középen ajtófülke.

## Következő lépések
1. Az ajtófülke rése (fent), majd `cab.py -- --samples 64` (2–3 perc) és `node tools/cab/shot.ts hatra,ej,hover`.
2. A koordinátornál: egérkezelés bekötése a `game.ts`-be (`docs/FULKE.md` eleje).
3. A két összevető kép eltérései, minden geometriamódosítás után újrasütéssel, különben elcsúszik a fénytérkép.
4. `material.ts`: a `nap1` árnyékfokozat mintavétele, hogy a fák árnyéka átfusson a pulton.

## Tanulságok
- A középső fedél NEM vízszintes: vízszintesnek véve a két fotó ellentmondott egymásnak, közös döntött síkkal egyezik.
- A `sharp` nyers képet fájlnévből nem olvas, csak pufferből (`tools/cab/encode.mjs`). A sütés CPU-n ~3 perc (96 minta).
- A megjelenítő három `nap0..2` irányfényt használ: a three fényhurkával háromszoros lenne a Nap, ezért a fülke saját fényszámítást végez.
- A `lights_fragment_begin` cseréjével a `material.dfg` is elveszett, ettől feketék lettek a fémek; ezért a `LIGHT_HEAD` megtartja a three eredeti blokkjának elejét.
- A sütést ne szakítsd meg: előbb a `light.webp`, utána a `cab.bin` íródik, a kettő csak együtt jó.
- Élő tükörhöz a megjelenítőben külön vágási menet kellene (`render/batch.ts`), ezért analitikus a tükörkép.
- A kezelőszervek egérfelirata nem a fotóról jön, hanem a `CONTROLS`-ból.

## PONTOSSAG-sorok
| elem | szint | forrás |
|---|---|---|
| Pult mérete, KK-lapok, műszerek, kapcsolók helye | B | a két fotó kamera-visszafejtése, a szélvédőnyíláshoz méretezve |
| Feliratok: Feszültség relé, Kompresszor, Szükségüzem, Vészmegvilágítás, Oldás bal/jobb, Fényszóró, Főlégtartály, Fővezeték | B | fotó |
| Hangosítás, Léptető jelfogó, Síp, segéd-kompresszor, Menetrendtábla világítás | B/C | fotó, részben olvasható |
| Hat bal oldali billenőkapcsoló, Ablaktörlő, Fűtés I–II, Ajtó zárás, Zárófény, Szellőző, Nyugtázás, homokoló, indulásjelző | C | a fotón nem olvasható vagy nem azonosítható, a játék kedvéért kiosztva |
| Villa + menetgomb egy tengelyen, Knorr és fékkar szögei, lámpák jelentése, a 4 kis LED, műszerek végkitérése, digitális sebességkijelző | C | becslés |
| Mennyezet, ajtófülke, jobb szekrény belső része, polc alatti csövek | C | becslés, részben fotó |
| Jobb pultrész, rádió | B | a 2011-es csepeli kocsi; a 2023-as H8-kocsin két kör műszer és más rádió van |

## Parancsok (Mac terminál, projektgyökér)
```
/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 tools/cab/fit2011.py
node tools/cab/atlas.mjs && node tools/cab/detail.mjs
/opt/homebrew/bin/blender -b -P tools/blender/cab.py -- --samples 96     # --nobake: a régi out/fulke/light.npy marad
node tools/cab/shot.ts m23,m11,elore,pult,bal,jobb
```
