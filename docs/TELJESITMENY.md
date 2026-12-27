# Teljesítmény

## 1.3.0 (2026-12-27, M1 Pro, beépített böngészőpanel, 1440×900-as nézet, magas minőség, automata vezető)

Helyenként 4–10 másodperces minta valós sebességű menetben, nem teljes vonalas bench. A képkockaidő a kijelző 120 Hz-es ütemét is tartalmazza.

| Helyzet | képpontarány | medián | p95 | p99 |
|---|---|---|---|---|
| nappal, km 3,0 | 1,04 * | 8,3 | 10,1 | 10,4 ms |
| nappal, km 4,2 | 1,04 * | 8,3 | 9,6 | 10,4 |
| nappal, km 6,4 | 1,04 * | 8,3 | 10,1 | 10,4 |
| nappal, km 11,4 | 1,04 * | 8,3 | 10,1 | 10,6 |
| nappal, km 23,4 | 1,04 * | 8,3 | 9,8 | 10,5 |
| nappal, km 2,9 | 1,5 | 8,3 | 10,0 | – |
| este, km 3,3 | 1,5 | 14,0 | 15,3 | – |

\* az automatikus grafika a gyors bejárás után lejjebb vette a felbontást.

A teljes vonal bejárása 300 m-es lépésekben: legfeljebb 244 rajzolási hívás és 1,74 M háromszög, rétegléptetési hiba nincs. A GPU-tárak igénye a sűrűbb világ miatt 5,22 M csúcs és 10,65 M index, ezért a kezdőméret 5,7 M / 11,8 M lett (korábban menet közben kétszer nőtt, ami akadást okoz).

**Indulás a Mac-alkalmazásban:** betöltés 4,9 s hideg és 5,2 s meleg indulásnál (korábban 3,4 s). Utána 90 ms-nál hosszabb képkocka csak az „Indulás” megnyomásakor van, 0,19 s; korábban az első 5 másodpercben 6–12 darab 0,2–1,1 s-os akadás volt.

**Este drágább:** az 1.2.0-ig a nappal lefordult árnyalók este sem számoltak lámpafényt (hibás uniform-másolás). Ez javítva, ezért az esti képkocka lassabb, mint korábban, de a 16,7 ms-os kereten belül van.

**Nyitott:** a `PROMPT.md` szerinti teljes vonalas, 1728×1117-es `npm run bench` továbbra sem futott (az `out/.pause-gpu` fent van).

## Mac-alkalmazás, 1.1.0 (2026-12-26 éjjel, M1 Pro, 1512×841-es ablak, 1,5-ös képpontarány, magas minőség, 17:00, automata vezető)

DMG-ből telepített alkalmazás, látható ablak. Helyenként kb. 4 másodperces minta, nem teljes vonalas mérés; a képkockaidő a kijelző 120 Hz-es ütemét is tartalmazza.

| Hely | sebesség | medián | p95 | p99 | hívás | háromszög |
|---|---|---|---|---|---|---|
| Örs után | 29 km/h | 8,3 | 10,1 | 10,5 ms | 148 | 1,00 M |
| Sashalom után | 50 | 8,3 | 10,3 | 229 * | 129 | 0,86 M |
| Mátyásföld alsó után | 59 | 8,7 | 10,1 | 11,9 | 140 | 0,84 M |
| Ilonatelep után | 40 | 8,3 | 9,7 | 10,1 | 149 | 0,73 M |
| Zsófialiget után | 59 | 8,3 | 9,8 | 23,3 | 158 | 0,69 M |
| Szilasliget után | 49 | 8,3 | 10,3 | 85 * | 125 | 0,62 M |
| Szentjakab után | 59 | 9,8 | 11,1 | 12,4 | 116 | 0,52 M |
| Szabadság tér után | 39 | 8,3 | 9,6 | 10,0 | 223 | 0,78 M |

\* áthelyezés utáni betöltés. Folyamatos menetben (Kerepes után, 33 s, 3557 képkocka) két hosszabb képkocka volt, 48 és 106 ms, új pályaszakasz betöltésekor; az oka nincs feltárva (a saját JS-idő közben 1 ms).

**Nyitott:** a `PROMPT.md` szerinti teljes vonalas, 1728×1117-es `npm run bench` továbbra sem futott. A GPU-tárak (4,6 M csúcs, 9,8 M index, 1792 példánysor) a teljes vonalon mért legnagyobb igényhez igazodnak; ha sűrűbb lesz a világ, újra kell mérni, különben hiányzó fák vagy akadás lesz belőle.

## Korábbi mérés (Grok-kör)

**Állapot: a cél (p95 ≤ 16,7 ms munka, p99 ≤ 20 ms, teljes vonal, 1728×1117, dpr 1,5) NEM teljesül, és a teljes vonal (`--full`) továbbra sem futott.** A rövid szakasz p95-e a javítás után is 16,7 ms fölött van, ezért a teljes vonalas mérést nem indítottam.

`npm run bench -- --from 0.6 --to 1.1 --view both --q "synth=3"`, látható ablak, 2592×1675 (dpr 1,5), magas minőség, 60 km/h, 2026-12-26 20:17–20:19, M1 Pro. Terhelés 7,3→6,8 (fülke) és 6,8→7,7 (külső). A GPU-időzítő továbbra is ellentmondásos (medián nagyobb, mint a munka), döntésre nem használtam.

## Rövid szakasz, alap (javítás után)

| ms | medián | p95 | p99 | max |
|---|---|---|---|---|
| fülke, munka | 13,7 | 19,5 | 21,5 | 517 |
| fülke, JS | 1,5 | 2,2 | 2,8 | 16,9 |
| külső, munka | 14,5 | 18,0 | 19,0 | 37,9 |
| külső, JS | 1,6 | 2,2 | 2,6 | 3,5 |

- Előző, terheltebb mérés (19:26): fülke munka 17,5 / 20,5, külső 15,7 / 21,0. A medián javult, a p95 még 2–3 ms-mal a 16,7 fölött van.
- Csúcs: fülke 166 hívás / 1,29 M háromszög, külső 160 / 1,19 M. Keret: 300 hívás, 3 M háromszög. A 2 M-s elfogadási terhelést ez a szakasz nem éri el.
- Feltöltés max: 2,0 ms (fülke), 0,1 ms (külső). A nagy `bufferSubData` ezen a szakaszon nem okoz képkockaakadást.
- JS-heap a fülkén 142→129 MB, a külsőn 129→131 MB. 0,5 km a szivárgás kizárásához kevés.
- Konzolhiba / `errors`: üres.

## Változónként

A dpr/MSAA sorok közben a gép terhelése 11–27 volt, a külső háromszögszám 1,19 M-ről ~0,71 M-re esett (más munkások közben változott a világ). Ezek a sorok **nem döntőek**. A hiányzó sorokat (`taps=4`, `lamps=0`, `lampskip=0`, `stoch=0`, `stochfar=0`, `q=medium`) nem tudtam lemérni: a Chrome bezáródott, a `waitReady` időtúllépett, majd megjelent az `out/.pause-gpu`.

| beállítás | nézet | munka medián / p95 | terhelés | megjegyzés |
|---|---|---|---|---|
| alap (dpr 1,5, MSAA 4, taps 9) | fülke | 13,7 / 19,5 | 7,3→6,8 | ez az érvényes alap |
| alap | külső | 14,5 / 18,0 | 6,8→7,7 | |
| `dpr=1` | fülke | 13,5 / 23,0 | 14,3→15,8 | terhelt; a külső p95 13,7, a fülke nem |
| `dpr=1` | külső | 11,0 / 13,7 | 15,8→13,1 | olcsóbb képpont, de a cél dpr 1,5 |
| `dpr=1.25` | fülke | 16,2 / 24,2 | 13,3→11,4 | terhelt, nem jobb az alapnál |
| `dpr=1.25` | külső | 13,3 / 18,6 | 11,4→18,4 | háromszög 0,71 M |
| `samples=2` | fülke | 16,2 / 19,5 | 24,6→19,8 | p95 azonos az alappal, medián rosszabb |
| `samples=2` | külső | 13,0 / 15,0 | 19,8→14,9 | háromszög 0,71 M |
| `samples=0` | fülke | 15,6 / 19,2 | 27,3→21,3 | MSAA kikapcsolása nem hozta le a p95-öt |
| `samples=0` | külső | 12,6 / 17,1 | 21,3→14,3 | |
| `taps=4` | — | nincs adat | — | Chrome Target closed, majd pause |
| `lamps=0` | — | nincs adat | — | waitReady 480 s túllépés |
| `lampskip=0` | — | nincs adat | — | a mérés megszakadt |
| `stoch=0` / `stochfar=0` | — | nincs adat | — | pause |
| `q=medium` | — | nincs adat | — | pause |

A dpr=1 külső mediánja mutatja, hogy a képpontshader továbbra is számít, de a fülke p95-e dpr=1 mellett sem ment 16,7 alá ezen a (terhelt) futáson. Az elfogadási mérés dpr 1,5-öt kér, ezért az alap dpr maradt 1,5.

## Mi változott a shaderben

- Nappal a pont- és reflektorlámpa-ciklus kimarad (`hevLit`). Éjjel megmarad.
- A `tiledStandard` stochastic ága eddig nem kapcsolt `HEV_STOCHASTIC` define-t, ezért nem futott. Most be van kapcsolva, de csak 56 m-en belül; távolabb egy mintavétel.
- Árnyékminta alapértéke maradt 9, MSAA 4, dpr 1,5: a hiányos mérés miatt nem állítottam át.

## Teljes vonal

`--full` **nem futott**. A rövid szakasz p95 (fülke 19,5 ms, külső 18,0 ms) nem közelíti meg eléggé a 16,7 ms-ot, a gép közben terhelt volt, a végén a GPU-mérés szünetelt.

## Kockázatok

- `env_ground` NaN: ezen a mérésen és a km 1,0 képeken a konzol nem jelzett NaN-t. A `pack.ts` továbbra is kihagyja a hibás háromszögeket. A terep-munkás dolga, ha újra előjön.
- `glBlitFramebuffer`: a céltextúra `internalFormat = 'RGBA8'`. A mostani shot/bench konzolján nem volt formátumhiba.
- Nagy közös puffer `bufferSubData`: rövid szakaszon a feltöltés max 2,0 ms. Teljes vonalon nincs mérve.
