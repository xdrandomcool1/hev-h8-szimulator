# Átadás: vezetőfülke (`fulke`)

## Kész, és hol van
- Kamera-visszafejtés: `tools/cab/fit2023.py`, `fit2011.py` (Blender Pythonnal), a kész kamerák: `tools/cab/cams.json` (hely a kocsi keretében, kamera→kocsi forgatás, függőleges látószög).
- Modell: `tools/blender/cab.py` (tartalom), `cab_lib.py` (testek), `cab_out.py` (normál, fénytérkép-UV, sütés, kimenet) → `public/models/cab.json` + `cab.bin`, ~53 ezer háromszög.
- Textúra: `tools/cab/atlas.mjs` → `public/tex/cab/atlas.webp` + `tools/cab/atlas.json`; `detail.mjs` → `detail.webp`; sütött `light.webp` (R égbolt, G fülkelámpa, B műszerfény; gyökös kódolás, skála: `meta.light`).
- Futó kód: `src/cab/cab.ts` (CabView), `assets.ts` (betöltés), `material.ts` (egy PBR-shader mindenre, üveg, analitikus tükör), `logic.ts` (kattintás/húzás), `display.ts` (kijelzők). `tsc` és `tests/cab.test.ts` (8/8) zöld.
- Önálló néző: `tools/cab/test.html`, `viewer.ts`, `shot.ts`.

- Képek (`out/fulke/`): `jatek_elore.png`, `jatek_pult.png`, `jatek_hatra.png` (a játékból, nappal), `osszevet_2023.jpg`, `osszevet_2011.jpg` (fotó | modell), `nezetek.jpg` (6 nézet), `m23.png`, `m11.png`, `hatra.png`, `pult.png`.

## Mostani javítások (2026-12-26, három kör)
- **Megvilágítás.** A játékban nincs félgömb-lámpa, ezért a `cab.ts` a Nap erősségéből állítja az eget. A shader (`material.ts`) erősebb ambient/ég-kitöltést kapott, a sütött égbolt-csatorna padlója 0,09. A Cycles-világ horizontja 0,28→0,52, újrasütve (sky átlag 0,098→0,118). A napos pult nem ég ki; a Knorr, a billenők, a csövek és a szék árnyékos oldala olvasható.
- **Hátsó rés.** Az ajtófülke DX0/DX1 oldallapjai `orient(quad(...), (.2, 1.9, -7.5))`, a hátsó zárólap a fülke felé néz. A `hatra` és `jatek_hatra` képen nincs átlátszó rés.
- **Szék és taburett.** Magasabb, szélesebb fekete támla fogantyúréssel, kopott bézs oldalfolt; a 2023-as kamera felé +20°-kal el van forgatva. A taburett hámlik, fém perem látszik. Méret és szög: C, fotóarány.
- **Knorr.** Világosabb öntvény, acél csavarok, nagyobb tárcsa és fogantyú; a forma és a világosság a 2011-es képen olvasható.

## Félbehagyva, ismert hibák
- A szék a fotón kerekebb, kopottabb; a sárga címke a támla hátán nincs meg. A taburett hámlása egyszerű folt.
- A Knorr a 2011-es műhelyfénynél még sötétebb; a csövek egyszerűbbek, a mikrofon rövidebb.
- A pult alatti tér sötétebb a 2011-es fotónál, de a csövek és a piros csap látszanak.
- 2023-as képhez: a KK-kapcsolók díszletállása eltér, az irattartó sötétebb.
- 2011-es képhez: a billenők kevésbé emelkednek ki, a lámpák fölötti táblák üresek.
- Felhő, fa, állomástető árnyéka nem jut be a fülkébe. A tükör peront és más vonatot nem mutat.
- Éjszakai kép csak az önálló nézőből van. Képkockaidő nincs mérve.
- A `game.ts` pick/highlight/click/drag/release hívásai a koordinátoré; a cab oldali API változatlan.

## Illesztett kamerák és méretek (kocsi kerete, m)
- 2023 (1280×960): hely (−1,280; 2,140; −8,329), yaw/pitch/roll 92,86/−32,94/3,49°, f 502 px, vfov 87,4°, rms 2,3 px. A KK-lapokra 55–58 mm jött ki, pedig a méretük szabad volt.
- 2011 (2918×2189): hely (0,007; 2,374; −7,490), 14,79/−35,53/3,06°, f 2426 px, vfov 48,6°. Műszer 74×136 mm, kapcsolóosztás 47,2 mm.
- A fenti y-ok 1,724-es pultsíkhoz tartoznak; a modellben a pult 1,710, a `cams.json` ezért 14 mm-rel lejjebb van.
- Bal pult: x −1,30…−0,575, z-ig −8,222. Középső és jobb fedél 15,1°-ban lejt a vezető felé, töréséle z −8,62; elejük z −8,170 és −8,326; jobb fedél x −0,29…0,283. Rolórudak x ±0,374. Hátfal kb. z −7,65, középen ajtófülke.

## Következő lépések
1. A szék kerekítése és a támla hátsó címkéje, ha lesz közelebbi fotó.
2. A Knorr további világosítása csak akkor, ha a napos pult nem ég ki.
3. `material.ts`: a `nap1` árnyékfokozat mintavétele, hogy a fák árnyéka átfusson a pulton.
4. Minden geometriamódosítás után újrasütés, különben elcsúszik a fénytérkép.

## Tanulságok
- A középső fedél NEM vízszintes: vízszintesnek véve a két fotó ellentmondott egymásnak, közös döntött síkkal egyezik.
- A `sharp` nyers képet fájlnévből nem olvas, csak pufferből (`tools/cab/encode.mjs`). A sütés CPU-n ~3 perc (64 minta).
- A megjelenítő három `nap0..2` irányfényt használ: a three fényhurkával háromszoros lenne a Nap, ezért a fülke saját fényszámítást végez.
- A `lights_fragment_begin` cseréjével a `material.dfg` is elveszett, ettől feketék lettek a fémek; ezért a `LIGHT_HEAD` megtartja a three eredeti blokkjának elejét.
- A sütést ne szakítsd meg: előbb a `light.webp`, utána a `cab.bin` íródik, a kettő csak együtt jó.
- Élő tükörhöz a megjelenítőben külön vágási menet kellene (`render/batch.ts`), ezért analitikus a tükörkép.
- A kezelőszervek egérfelirata nem a fotóról jön, hanem a `CONTROLS`-ból.
- A szék Y-forgása: −24° a 2023-as kamerának a hátát mutatta, +20° a támla elejét.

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
| Vezetőülés magassága, szélessége, +20° elforgatás, taburett kopása | C | a 2023-as fotó aránya; mm-es adat nincs |
| Ajtófülke oldallapjainak iránya | B | a hátranézeti rés a rossz normálisból jött |

## Parancsok (Mac terminál, projektgyökér)
```
/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 tools/cab/fit2011.py
node tools/cab/atlas.mjs && node tools/cab/detail.mjs
/opt/homebrew/bin/blender -b -P tools/blender/cab.py -- --samples 64     # --nobake: a régi out/fulke/light.npy marad
node tools/cab/shot.ts m23,m11,elore,pult,bal,jobb,hatra
npm run -s shot -- out/fulke/jatek.json out/fulke
node tools/cab/compare.mjs
```
