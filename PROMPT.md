# Feladat: H8 HÉV szimulátor (Örs vezér tere – Gödöllő)

Építs böngészőben, localhoston futó 3D vezetőállás-szimulátort a budapesti H8-as HÉV-ről. A játékos a LEW MXA motorvonat vezetőfülkéjéből végigvezeti a teljes, 24,7 km-es vonalat Örs vezér terétől Gödöllőig és vissza, mind a 20 megállóval. A felhasználó ismeri ezt a vonalat: az a cél, hogy ráismerjen minden megállóra.

Munkamappa: `/Users/mac/Desktop/hev`. Mindent itt hozz létre. A felhasználóval magyarul, tegezve, tömören beszélj.

## Prioritások (ütközésnél a korábbi nyer)

1. **A nyomvonal 1:1.** Valós koordináták, méterben, torzítás és rövidítés nélkül.
2. **A jármű és a vezetőfülke 1:1**, működő kezelőszervekkel.
3. **A 20 megálló és közvetlen környezetük** felismerhető, a valós helyén. Örs vezér tere kiemelten.
4. **Stabil 60 FPS** ezen a gépen (M1 Pro, 16 GB).
5. Minden más (időjárás, éjszaka, pontozás) csak akkor, ha az 1–4. kész és ellenőrzött.

## Ami már megvan: ezt használd, ne kutasd újra

| Fájl | Tartalom |
|---|---|
| `reference/ADATLAP.md` | Vonal, megállók, járműméretek, vezetési logika, fülke, adathiányok, források. **Ezt olvasd el először.** |
| `reference/data/track_centerlines.json` | Mindkét vágány tengelye méterben (EOV, origó: Örs), `s` hosszmérettel, sebességgel, hidakkal, nyers felszínmagassággal |
| `reference/data/stations.json` | 20 megálló × 2 irány: `s`, koordináta, peronoldal, peronhossz, menetidő |
| `reference/data/osm_corridor_300m.json` | A vonal 300 m-es sávja: 5915 épület, utak, kitérők, útátjárók, jelzők, oszlopok, fák, vizek |
| `reference/data/osm_h8_route.json` | A két H8-reláció nyersen |
| `reference/data/dem_copernicus_glo30.tif` | Domborzat, 30 m-es **felszínmodell** |
| `reference/data/timetable_h8_h9.json` | Valós H8/H9 menetrend (hétköznap, szombat, vasárnap) |
| `reference/photos/` | Referenciafotók megállónként, `40` jármű, `41` vezetőfülke, `42` utastér |
| `reference/data/photos_index.json` + `tools/fetch_photos.py` | 721 fotó indexe licenccel, és a letöltő a továbbiakhoz |

## Kötött döntések

- **Technika:** TypeScript, Vite, three.js, `WebGLRenderer` (WebGL2). Ezzel a kombinációval készült a lenti mérés ezen a gépen. Indítás: `npm install`, majd `npm run dev`. Futás közben ne kelljen internet vagy API-kulcs.
- **Modellek:** a geometriát kódból vagy a gépen lévő Blenderrel (`/opt/homebrew/bin/blender`, headless Python) állítsd elő, reprodukálható szkriptekkel, GLB-be. A szkriptek maradjanak a repóban.
- **Google Maps, Street View, 3D Tiles:** ne tölts le belőle, és ne rajzolj át róla semmit. A Google szabályzata tiltja a belőle készített 3D-modellt és az offline használatot. OSM-et, a Commons-fotókat és a felhasználó saját képeit használd.
- **Fizetős szolgáltatást** (kép-, 3D-, hanggenerálás, felhő) ne használj kérdés nélkül.
- **Bal oldali közlekedés:** Gödöllő felé a bal vágányon megy a vonat.

## Pontossági szabály

Az „1:1” itt ellenőrizhető állítás. Vezess `docs/PONTOSSAG.md`-t, ahol minden jelentős elem kap egy szintet: **A** mért/OSM/hivatalos adat, **B** fotóról levezetett, **C** becslés. Ahol nincs adat, becsülj hihetően, jelöld C-vel, és írd fel a „Fotó kell a felhasználótól” listára. Hiányzó adatot tényként soha ne tüntess fel.

Ismert csapdák:

- A magasságmodell fákat és házakat is tartalmaz. A pályaszintet külön simítsd, legfeljebb 35 ‰-kel; a hidak, bevágások, töltések és útátjárók legyenek konzisztensek vele. A terep igazodjon a pályához, ne fordítva.
- Az OSM-pontok ritkák (átlag 45 m, helyenként 600 m). Egyenesek és ívek közé tegyél átmeneti íveket, de a pálya 0,5 m-nél jobban sehol ne térjen el az OSM-vonaltól.
- 25 km-es világban a 32 bites lebegőpontos koordináta remeg: használj kamerához közeli (lebegő) origót.
- A `szuperhév` fotók a felújított H5-ös egységet mutatják, nem a H8 járművét.
- Szentjakabhoz nincs használható fotó. A fotómappák besorolása a Commons kategóriáit követi: Örsnél akad köztük oda nem illő kép (pl. autó), ezeket hagyd figyelmen kívül.

## Mit kell tudnia

**Vezetés.** Az ADATLAP szerinti menetgomb, villa, villamos fékkar, Knorr fékezőszelep, ajtók, kürt, lámpák, egérrel és billentyűzettel is. A fizika a valós tömegből, teljesítményből, emelkedőből és ívellenállásból jöjjön. Ajtónyitás csak a peron felőli oldalon, indulás csak csukott ajtóval. A fülke műszerei és visszajelzői élő értéket mutassanak.

**Világ.** Mindkét vágány, kitérők, állomási és tároló vágányok, aljak, zúzottkő, felsővezeték oszlopokkal, útátjárók működő fénysorompóval, hidak (Körvasút, Rákos-patak, Szilas-patak, M0, M31), a Cinkota kocsiszín, a Kerepesi út és a vonal menti beépítés. Az ellenvonatok a valós menetrend szerint járjanak.

**Megállók.** Mind a 20 egyedi: a valós peronelrendezés, tető, épület, névtábla, korlát, utasvárók, és a környezet jellegzetes épületei a fotók alapján. Örsnél a középperon a V-alakú tetővel, a három vágány, az ütközőbakok, a kijelző, a felüljáró, a Sugár, az Árkád, az IKEA, a villamos- és buszvégállomás.

**Kamera és mód.** Vezetőfülke (szabad körbenézés), utastér, külső, szabad kamera. Indulás bármelyik megállóból, mindkét irányban, kis- vagy nagyegységgel. Kell egy automata vezető is, mert az a teszteléshez is szükséges.

## Teljesítmény

Mért alap ezen a gépen (three.js 0.188, headless Chrome, Metal): a teljes sáv valós épületeivel, 60 000 fával, árnyékkal, átlag 2,07 millió háromszöggel és 26 rajzolási hívással a képkockaidő mediánja 5,1 ms, a p95 6,2 ms volt 2592×1676-on. Textúrák, üveg, tükör és játéklogika nélkül, tehát a tartalék valós, de nem végtelen.

- Csak az renderelődjön, ami látszik: 500 m-es darabok, látótér-vágás, LOD, távoli darabok kirakása a memóriából, példányosítás a fákra, aljakra, oszlopokra.
- Keret: legfeljebb 3 millió háromszög és 300 rajzolási hívás képkockánként.
- Betöltés közben se akadjon: a darabok előkészítése workerben, a GPU-feltöltés elosztva.
- Legyen F3-ra előhívható mérőpanel és egy `npm run bench`, amely automata vezetővel méri a vonalat.

## Swarm: Opus 5.6, high

Te vagy a koordinátor. A részfeladatokat subagentekkel végeztesd.

- Minden subagent **Opus 5.6, `high`** erőfeszítéssel fusson. Ne `xhigh`, ne `max`, és ne kisebb modell. Használd a `hev-worker` típust (`.claude/agents/hev-worker.md`), ebben ez rögzítve van. Ha nem érhető el, add meg minden hívásnál: `model: "opus"`, `effort: "high"`.
- Egyszerre legfeljebb 5 fusson, és GPU-mérést egyszerre csak egy végezzen, különben a gép 16 GB memóriája és az eredmények is megsínylik.
- Egy fájlnak egy gazdája legyen. A megbízásban szerepeljen: cél, saját fájlok, bemenő adatok, interfész, elfogadási feltétel.
- A jelentésüket ne fogadd el bemondásra: nézd meg a képernyőképet, futtasd le a tesztet.

Javasolt felosztás: (1) pálya, magasság, vágányok, felsővezeték; (2) MXA külső és utastér; (3) vezetőfülke és kezelőszervek; (4) renderelés, darabolás, LOD, mérés; (5) fizika, vezetési logika, biztosítóberendezés, forgalom; (6) terep, épületek, utak, növényzet; (7–10) megállók négy csoportban: Örs–Nagyicce, Sashalom–Cinkota, Ilonatelep–Szilasliget, Mogyoród–Gödöllő; (11) független ellenőr, aki nem írt modellt.

## Mérföldkövek

Csak ellenőrzött mérföldkőre építs tovább. Hozz létre helyi git-tárolót, és mérföldkövenként commitolj; távoli tárolóba ne tölts fel.

1. **Alapok:** projektváz, közös koordináta-rendszer és interfészek leírva a `docs/ARCHITEKTURA.md`-ben. Ezt te készíted el, mielőtt a párhuzamos munka indul.
2. **Végigvezethető vonal:** teljes pálya, terep, egyszerű épületek, 20 megállóhely, működő fizika, automata vezető.
3. **Minta-szakasz végleges minőségben:** Örs vezér tere – Rákosfalva az MXA-val és a kész fülkével. Mutasd meg a felhasználónak képernyőképekkel, és ez alapján állítsd be a mércét a többire.
4. **Teljes vonal** ugyanebben a minőségben.
5. **Forgalom, hangok, finomítás, végső ellenőrzés.**

## Kész, ha

- [ ] Automata teszt igazolja: a pálya legfeljebb 0,5 m-re tér el az OSM-tengelytől, hossza 24,7 km ± 50 m, minden megálló `s` értéke ± 2 m-en belül egyezik a `stations.json`-nal, az emelkedő sehol nem több 35 ‰-nél.
- [ ] A járműmodell befoglaló méretei, forgócsaptávja, tengelytávja, kerékátmérője ± 1 cm-en belül egyeznek az ADATLAP-pal.
- [ ] Az automata vezető a sebességkorlátokat betartva 46–50 perc alatt ér végig, mindkét irányban, minden megállóban a peronnál megállva.
- [ ] Mind a 20 megállóról van játékbeli kép a referenciafotóval azonos nézőpontból, egymás mellett a `docs/osszevetes/` mappában, és a független ellenőr átnézte őket. Ahol nincs fotó, ez oda van írva.
- [ ] A vezetőfülkéről ugyanilyen összevetés készült mindkét referenciafotóval, és minden modellezett kezelőszerv működik vagy dokumentáltan díszlet.
- [ ] `npm run bench` a teljes vonalon, látható ablakban, 1728×1117-es nézettel és 1,5-ös képpontaránnyal, fülke- és külső nézetben: p95 ≤ 16,7 ms, p99 ≤ 20 ms, és a memóriahasználat nem nő folyamatosan.
- [ ] `npm run build` hibátlan, a böngészőkonzol hibamentes, a `README.md` leírja az indítást és a billentyűket.
- [ ] Az alkalmazás névjegyében szerepel az OpenStreetMap, a Copernicus, a BKK és a felhasznált fotók szerzője, licence.

Dolgozz végig önállóan. Csak akkor állj meg kérdezni, ha pénzbe kerülne, valamit közzé kellene tenni, vagy a felhasználó döntése nélkül rossz irányba mennél. A végén mondd el, mi készült el, mit mértél, és mi maradt becslés. A nem teljesített pontot nevezd meg, ne hallgasd el.
