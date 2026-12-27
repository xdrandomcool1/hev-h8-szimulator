# H8 HÉV szimulátor

Vezetőállás-szimulátor a budapesti H8-as HÉV-ről: Örs vezér tere – Gödöllő, 24,7 km, 20 megálló, LEW MXA motorvonat. Böngészőben vagy Mac-alkalmazásként fut, internet nélkül is.

A nyomvonal, az utak és az épületek alaprajza OpenStreetMap-adatból készült, méterben, rövidítés nélkül. A megállók Wikimedia Commons-fotók, a vonal menti környezet egy végigutazós fülkevideó alapján készült. Hogy mi mért adat, mi fotóról levezetett és mi becslés, azt a [docs/PONTOSSAG.md](docs/PONTOSSAG.md) írja le.

> Magáncélú hobbiprojekt. Nem a BKK, a BKV vagy a MÁV-HÉV terméke.

## Telepítés Macre

1. Töltsd le a gépedhez való fájlt a [Releases](../../releases) oldalról: Apple Siliconra (M1 és újabb) az `arm64`, Intel-Macre az `x64` végűt. Hogy melyik géped van: Apple menü → A Mac névjegye.
2. Nyisd meg, és húzd a **H8 HEV** ikont az Applications mappába.
3. Az alkalmazás nincs Apple-fejlesztői tanúsítvánnyal aláírva, ezért az első indítást a macOS letiltja. Ilyenkor: Rendszerbeállítások → Adatvédelem és biztonság → „Megnyitás mindenképp”. Ezt gépenként egyszer kell megtenni.

## Futtatás forrásból

Node.js 24 vagy újabb kell hozzá.

```bash
npm install
npm run dev
```

## Vezetés

A bal oldali kártya mindig kiírja a következő teendőt és a hozzá tartozó gombot.

| Egyszerű vezetés | |
|---|---|
| <kbd>W</kbd> vagy <kbd>↑</kbd> | gáz, a kar egy fokkal előre |
| <kbd>S</kbd> vagy <kbd>↓</kbd> | fék, a kar egy fokkal hátra |
| <kbd>X</kbd> vagy <kbd>0</kbd> | gurulás |
| <kbd>E</kbd> | ajtók nyitása és zárása |
| <kbd>R</kbd> | tolatás, ha túlfutottál a megállón |

| Általános | |
|---|---|
| <kbd>Tab</kbd> | térkép az összes vonattal |
| <kbd>1</kbd>–<kbd>4</kbd> | fülke, utastér, külső, szabad kamera |
| <kbd>5</kbd> | váltás egyszerű és valódi fülke között |
| <kbd>6</kbd> | időjárás |
| <kbd>Q</kbd> | automata vezető |
| <kbd>Szóköz</kbd> | kürt |
| <kbd>⌫</kbd> | vészfék |
| <kbd>H</kbd> / <kbd>Esc</kbd> | súgó / menü |

Játékvezérlővel is vezethetsz (Xbox, PlayStation): RT gáz, LT fék, A ajtó, X kürt, Y kamera, Start menü. A teljes kiosztás a súgóban van (<kbd>H</kbd>).

A játék minden kiszolgált megállónál ment. Ha bezárod, a főmenü „Félbehagyott menet” kártyájáról onnan folytathatod, ugyanazzal a pontszámmal és menetrenddel. Ha az ablak a háttérbe kerül, a játék magától megáll.

A kocsik a rugóikon mozognak: fékezéskor bólintanak, ívben dőlnek, a sínillesztéseken és a váltókon zökkennek. Ha zavar, a menü „Kocsimozgás” kapcsolójával kikapcsolható.

A valódi fülkében a villa, a menetgomb, a villamos fék és a Knorr-légfék külön kezelhető; a teljes kiosztás a játék súgójában van.

## Fejlesztés

| Parancs | |
|---|---|
| `npm test` | tesztek |
| `npm run build` | webes build a `dist` mappába |
| `npm run app` | Mac-alkalmazás a `release` mappába |
| `node tools/serve.mjs` | a kész build kiszolgálása: http://localhost:4180 |
| `npm run data` | játékadatok újraépítése a `reference/data` forrásaiból |

Felépítés: [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md).

## Források

- Térkép: © [OpenStreetMap közreműködők](https://www.openstreetmap.org/copyright), ODbL 1.0
- Domborzat: Copernicus DEM GLO-30, © DLR e.V. 2010–2014 és © Airbus Defence and Space GmbH 2014–2018, az EU és az ESA Copernicus programja
- Menetrend: BKK GTFS
- Utasok: saját metrós játékból átvett modell és mozgás; alaptestek: Blender Studio Human Base Meshes 1.4.1 (CC0)
- Vonal menti környezet mintája: „H8 Örs vezér tere ► Gödöllő (2018. október)” végigutazós videó (YouTube, Sebeko Jr.); képkocka nincs a repóban
- Fotók: Wikimedia Commons, szerzőnként és licencenként: [reference/photos/LICENCEK.md](reference/photos/LICENCEK.md)
- [three.js](https://threejs.org) (MIT)
