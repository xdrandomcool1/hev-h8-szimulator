# Átadás: megálló 9–12 (Kistarcsa kórház, Kistarcsa, Zsófialiget, Kerepes)

Gazda: megálló-munkás m09. Csak `src/stations/s09_kistarcsa_korhaz.ts`, `s10_kistarcsa.ts`, `s11_zsofialiget.ts`, `s12_kerepes.ts`, `out/m09/**`, ez a fájl.

## Kész
- A négy tartalék (`fallbackStation`) le van cserélve saját `build`-re.
- Oldalperon: OSM-szakasz → közelebbi vágány, **külső** oldal (nem a két vágány közé). Él ≥ 1,55 m a tengelytől. Kerepesen a tengelytáv ~3,34 m, ezért keskenyebb sáv.
- Számolt él: mind a 8 peronnál a saját vágánytól 1,55 m, a másiktól Kórház/Kistarcsa/Zsófia ~5,9–6,3 m, Kerepes 4,54 m.
- Berendezés: közös kit (`kitPlatformStrip`, névtábla, vitrin, lámpa, pad, kuka, váró, korlát).
- Kórház: gyalogos aluljáró lépcsőházak (OSM tunnel 120021902, km 9664), hálós korlát, külső kerítés.
- Kistarcsa: eltolt peronok, felvételi épület (krém fal, vörös nyeregtető, VÁRÓTEREM), gyalogos átjáró km 10702.
- Zsófialiget: eltolt peronok, üveges váró, út felőli korlát.
- Kerepes: állomásépület (halványzöld, óra, Kerepes tábla), rácsos tartóoszlop, fényvető, vágányközi kerítés.

## Képek
- 1. kör: `out/m09/r1/r1_*.png` (1600×1000)
- 2. kör: `out/m09/r2/r2_*.png`
- 3. kör (kitre átírás után): `out/m09/r3.json` kész, a futás az `out/.pause-gpu` miatt nem indult.
- 4K: `out/m09/k4.json` (3840×2160), ugyanígy vár.
- Compare: `out/m09/compare.json` → `node tools/compare.ts out/m09/compare.json out/m09/compare`

Megnézett 1–2. kör: a peron nem fedi a vágányt; Kistarcsa és Zsófialiget névtábla olvasható; Kórház aluljárója a 2. körben még sötét tömb volt (3. körben javítva, kép nincs). Kerepesen a saját ház mögött/előtt ott van az általános OSM-épület.

## Overrides (kérés, a fájlt nem írtam)
A `src/stations/overrides.ts` jelenleg üres. Ezeket kellene kihagyni, különben dupla ház:
- **1352448581** Kerepes `building=train_station` HÉV-állomás
- **688696187** Kistarcsa felvételi épület (legközelebbi OSM-ház a peronhoz)
- esetleg **688696186** ugyanott, hátsó tömb
- **658672141**, **658672142** Kórház kis házak (141 a 3 m-es vágányszabály miatt már kimarad)

## PONTOSSAG
| elem | szint | forrás |
|---|---|---|
| Megálló `s`, peron OSM-szakasz, hossz | A | `stations.json` / OSM |
| Vágánytengely, kórházi aluljáró km 9664, kistarcsai gyalogátjáró km 10702 | A | `track.json` |
| Kerepes állomásépület alaprajz 1352448581 | A | OSM |
| Kistarcsa felvételi épület helye 688696187 | A | OSM; a modell téglalap, C az alaprajz egyszerűsítése |
| Peronél 1,55 m, peronmagasság 0,30 m, peronszélesség | C | ADATLAP: nincs mért peronmagasság |
| Kórház lépcsőház, Kistarcsa/Kerepes homlokzat, várók | B/C | Commons fotók 2023–2026; magasság fotóarány |
| Zsófialiget névtábla, üvegváró | B | 2023 és 2026 fotók |
| Kerepes rácsos oszlop, fényvető | B | 2020–2023 fotók; magasság C |

## Fotó / hiány
- Kórház: aluljáró belső lépcsője, peron alatti átvezetés pontos belmérete.
- Kistarcsa: felvételi épület a peron felől, takarás nélkül.
- Zsófialiget: 2017-es fabódé már nincs; a 2023-as zöld váró a mérvadó.
- Kerepes: a ház vágány felőli homlokzata; P+R a fotón látszik, OSM parkoló megvan, saját parkolót nem építettem.
- 4K és compare a GPU-szünet miatt hiányzik.

## Szerződés
- `overrides.ts` bővítése a fenti id-kkel (koordinátor / overrides gazda).
- `kitPlatforms` a Kistarcsa befelé peron OSM-vonalát a vágányok közé tenné; ezért `kitPlatformStrip` + saját külső oldal.
