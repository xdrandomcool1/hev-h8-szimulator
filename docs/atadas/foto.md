# Átadás: referenciafotó és összevetés (`foto`)

Dátum: 2026-12-26. Saját fájlok: `tools/fetch_photos.py` (nem kellett javítani), `reference/photos/**`, `docs/osszevetes/**`, `docs/atadas/foto.md`, `out/foto/**`, `public/data/credits_used.json`, `docs/PONTOSSAG.md` fotólista.

Forrás: csak Wikimedia Commons, a `reference/data/photos_index.json` licencelt tételei. Google-kép nincs.

## Letöltés

`python3 tools/fetch_photos.py` csoportokra bontva (max. ~80 s / futás). A szkript a már meglévő fájlt kihagyja.

| Megálló | Letöltött kép | Index | Megjegyzés |
|---|---:|---:|---|
| 00 Örs vezér tere | 57 | 105 | cél ≥ 30 teljesült; a 2025-ös sorozatban autó, mélygarázs, villamos is van |
| 01 Rákosfalva | 16 | 27 | |
| 02 Nagyicce | 16 | 17 | |
| 03 Sashalom | 16 | 20 | |
| 04 Mátyásföld, repülőtér | 16 | 26 | |
| 05 Mátyásföld, Imre utca | 16 | 19 | |
| 06 Mátyásföld alsó | 16 | 16 | az index összes tétele megvan |
| 07 Cinkota | 42 | 59 | |
| 08 Ilonatelep | 38 | 48 | a 2023-as M0-képek mellett megvannak a megállófotók is |
| 09 Kistarcsa, kórház | 16 | 27 | |
| 10 Kistarcsa | 16 | 21 | |
| 11 Zsófialiget | 15 | 15 | az index összes tétele megvan |
| 12 Kerepes | 16 | 21 | |
| 13 Szilasliget | 10 | 10 | az indexben nincs több; 9 megállófotó + 1 2015-ös váró |
| 14 Mogyoród | 27 | 46 | |
| 15 Szentjakab | 15 | 0 a saját csoportban | a 14 db 2023-as megállófotó a `30_line_general` indexben volt; átkerültek a `15_szentjakab` mappába. Több Commons-kép nincs. A 2020-as buszkép nem a megálló. |
| 16 Erzsébet park | 27 | 27 | |
| 17 Szabadság tér | 50 | 50 | **gyenge:** mind az „A Nagy Világ” falfestmény; peronfotó nincs |
| 18 Palotakert | 20 | 20 | |
| 19 Gödöllő | 25 | 25 | |
| 30 vonal | 38 | 71 | köztük a Szentjakab-sorozat |

Összesen a `reference/photos` alatt kb. 559 fájl. Szentjakabhoz **van** használható fotó (ellentétben a korábbi ADATLAP-megjegyzéssel). Szabadság térhez továbbra sincs jó megállófotó.

## Összevetés

Megállónként 2 nézőpont: `docs/osszevetes/spec/00.json` … `19.json`.
Futtatás: `node tools/compare.ts docs/osszevetes/spec/<nn>.json docs/osszevetes`.

Első Örs-kör lefutott (`docs/osszevetes/00_ors_a.jpg`, `00_ors_b.jpg`, 20:28): a kamera a vágányok között / a kocsiban volt, a HUD látszott. Kalibráció: `out/foto/cal/ors_*.png`, `rak_*.png`. A specek ezután a peronra kerültek, HUD-elrejtő `eval`-lal. A javított Örs-compare a GPU-szünet miatt nem írta felül a 20:28-as képeket.

A többi compare és a 4K a jelentéskor **nem futott le**: `out/.pause-gpu` miatt a `tools/browser.ts` `exit 2`-vel kilép. A specek megmaradnak, később újrafuttathatók. A játékbeli oldal ekkor még több megállónál a készülő modellt vagy a tartalékot mutathatja.

4K spec (összevetés, nem a játék alapfelbontása): `out/foto/4k.json`.
Parancs, ha a GPU-szünet feloldódik:
`npm run -s shot -- out/foto/4k.json out/foto --w 3840 --h 2160`
Várt kimenet: `out/foto/4k_00_ors_a.png`, `4k_00_ors_b.png`, `4k_01_rakosfalva_a.png`, `4k_07_cinkota_b.png`, `4k_19_godollo_a.png`.

Tablók a válogatáshoz: `out/foto/tablok/*.jpg`.

## PONTOSSAG

| Elem | Szint | Forrás |
|---|---|---|
| Összevető nézőpontok kamerája | C | fotókompozíció + pályához kötött kalibrációs kép; pose.ts nem futott minden megállóra |
| Szentjakab fotók megléte | A | Commons 2023-09-29, 14 kép |
| Szabadság tér fotóhiány | A | index 50 tétel, egyiken sincs HÉV-peron |

## Fotó kell a felhasználótól

- Gödöllő, Szabadság tér: peron mindkét irányból, névtábla, feljáró.

## Gyenge / hiány

- Szabadság tér: nincs összevethető megállófotó.
- Szilasliget: csak 10 Commons-kép, a 12-es cél nem teljesíthető az indexből.
- Compare 01–19 és a 4K képek a GPU-szünet miatt hiányoznak.
- `public/data/credits.json` nem tartalmazza az újonnan letöltött fájlok egy részét (pl. Szentjakab); a compare felirata ilyenkor „nincs”. A `credits.json` nem ennek a munkásnak a fájlja.
