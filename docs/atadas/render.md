# Átadás: megjelenítés (`render`)

Állapot: 2026-12-26 kb. 19:35, lezárva. A teljes új megjelenítő bekötve és fut. Félbehagyott módosítás nincs. Van mérés, és az **NEM teljesíti a célt** (lásd Mért számok); az elfogadási feltételek nincsenek igazolva.

## Kész (kód megvan)
- `src/render/pbr.ts` (`tiledStandard`, `foliage`, `glass`, `wire`), `textures.ts`, `shared.ts`, `tools/tex/lib.ts`, minta `tools/tex/render.ts` → `public/tex/render/`. Leírás: `docs/ANYAGOK.md`.
- `chunks.ts`: three ShaderChunk globális cseréje: 3 fokozatú árnyék, légköri pára, tónusleképezés (AgX + enyhe kontraszt), összevont rajzolás.
- `pack.ts` (worker): darabonként egy csúcs-/indexpuffer, 32/64/128 m-es világrács-cellák. `arena.ts`: közös GPU-puffer szabadlistával. `batch.ts`: anyagonként egy multi-draw, vágás és LOD cellánként. `streaming.ts`: betöltési sorrend, 2 ms/képkocka feltöltési keret, kirakás hiszterézissel.
- `atmosphere.ts` + `skyWorker.ts` + `sky.ts`: napállás (NOAA, nyári idő), légkör, felhők, PMREM, expozíció. `lights.ts`: CSM, éjszakai lámpakészlet. `glow.ts`: távoli fénypontok. `quality.ts`: low/medium/high (`?q=`).
- `view.ts`: MSAA 4× célfelület, fordított float mélység, előfordítás és bemelegítés, `GpuTimer`, éjszakai `Bloom`.
- `synth.ts` + `synthKit.ts`: szintetikus terhelés `?synth=1`. `tools/browser.ts` `waitHev`: hibás indulásnál azonnal kilép.

- `perfPanel.ts` (F3, `PerfPanel`): lefordul, de a játékban még senki nem nézte meg. `tools/bench.ts`: fut, egy rövid szakaszon kipróbálva; `--full`/`--real` még nem.
- `out/render/prof.ts` (ideiglenes): állóképen anyagonként kikapcsolva mér, `node out/render/prof.ts "synth=1"`.

## Nincs kész
1. A GPU-idő leszorítása (ez a legfontosabb).
2. `docs/TELJESITMENY.md` csak részszakaszt tartalmaz; a teljes vonal (`--full`, `--real`) nincs mérve.
3. Az első képsor alapján nappal és a fülke túl sötét volt; az expozíció azóta 0,62 → 1,3 (`sky.ts apply`), környezeti fény 1,35. Az új képeket megnéztem (dél, este, éjjel, `out/render/*.png`): nappal és a fülke már jól látszik; referenciafotóval NEM vetettem össze, reggeli kép nincs. Vágás ~0,4 ms.

## Bekötendő a `src/app/game.ts`-be
- F3: `const p = new PerfPanel(view)`, gombra `p.toggle()`, képkocka végén `p.update()`. Betöltőképernyő: `view.ready(700)`.
- Fényszóró: `headlightFrom(train.leadCar, view.lamps.headlight)` és `view.lamps.headlight.on = 0|0.4|1` (`lights.ts`).
- Dátum: `?date=2026-12-26` vagy `date=today`; alap 2026-05-20 (lombos évszak, a legtöbb fotóhoz illik; saját döntés). `?q=`, `?synth=`.
- `render()` az `init()` vége előtt nem rajzol (szándékos).

## Ismert hibák, kockázatok
- Terep-réteg: `env_ground` NaN csúcsokat adott (a0_0: 1002 db). A `pack.ts` kihagyja az érintett háromszögeket és jelzi; a hiba oka a terep-munkásé.
- `glBlitFramebuffer` formátumhiba: a céltextúra `internalFormat = 'RGBA8'` a javítás, ellenőrizendő.
- A nagy közös puffer `bufferSubData`-ja mérendő (Metal alatt teljes másolást okozhat); tartalék: külön kis puffer + `copyBufferSubData`.

## Következő lépések
1. Képek összevetése a referenciafotókkal, reggeli kép. 2. GPU-idő csökkentése, változónként mérve: `?dpr=1`, `?q=low`, MSAA 2, árnyékszűrő 9 → 4 minta, `stochastic` csak közelre, lámpaciklus nappal. 3. Bench újra, majd `--full` mindkét nézettel. 4. Teszt, TELJESITMENY.md.

**Érvényes, árnyékos mérés: `docs/TELJESITMENY.md`** (munkaidő medián / p95: fülke 17,5 / 20,5 ms, külső 15,7 / 21,0 ms; 25 ms feletti köz 93/1659 és 77/1814; csúcs 163 hívás, 1,24 M háromszög; 0,6–1,1 km, `synth=3`, terhelés 12–20). Az ottani GPU-időzítő ellentmondásos.

## Mért számok (korábbi, 2592×1675, `synth=1`, közben más munkások futottak, 1 perces terhelés 14–15 → torzít)
| Mérés | medián | p95 | p99 | max (ms) |
|---|---|---|---|---|
| fülke, 0–1,2 km, 60 km/h, munka | 15,6 | 20,4 | 23,5 | 732 |
| ugyanaz, GPU-időzítő | 13,0 | 17,6 | 20,6 | 28,6 |
| ugyanaz, JS | 1,2 | 1,5 | 1,7 | 357 |

- **Ez a mérés HIBÁS alapon készült:** egy megjegyzés levágta a `sky.ts update()` végét, ezért az első környezeti térkép után az árnyékmenet ki volt kapcsolva. Javítva; árnyékkal lassabb lesz. Csak nagyságrendnek jó, újra kell mérni.
- Csúcs 80 hívás, **0,67 M háromszög**: a synth terhelés itt messze nem éri el a 2 M-t, `synth=2..3` kell az elfogadáshoz. 144 képkocka volt 25 ms felett.
- Állókép 1 km-nél, árnyékkal (medián ms): alap 16,5; árnyék nélkül 14,0; darabok nélkül 7,8; ég nélkül 14,7. A sorozat zajos (egyes elemek kikapcsolva LASSABBNAK látszanak, akár 19,2), anyagonként ne vonj le belőle következtetést.
- Szünet nélküli rajzolás (`out/render/prof2.ts`, terhelés 15–26), teljes képkocka fülke / külső: 15–18 / 11–17 ms; az üres jelenet 2–5, az ég ~1–2 ms. `dpr=0.75`: 9,9–11,3 / 7,7–8,0 ms, tehát a képpontshader a szűk hely, nem a háromszög.
- **Nem eldöntött:** `taps=4` vagy 9 árnyékminta, `samples=0/2/4`, `lamps=0/4`. Az azonos beállítás két futása is 1–3 ms-mal tér el, a különbségek ezen belül vannak. A `taps` alapértéke ezért maradt 9. Terheletlen gépen kell újramérni.
- A `gl.finish`/`readPixels` alatti idő a GPU pillanatnyi órajelétől is függ; két futást csak azonos körülmények közt hasonlíts.

## Tanulságok
- Indexpuffert először `ELEMENT_ARRAY_BUFFER`-hez kell kötni (VAO = null), különben a WebGL később nem engedi.
- A three r188-ban nincs példányos multi-draw: a `WEBGL_multi_draw` objektum metódusa van kiegészítve (`installInstancedMultiDraw`).
- A `modelMatrix[3].x` a batcheknél adat (−1 = darab, ≥ 0 = futam kezdete), nem eltolás.
- Ugyanaz az anyag batch-en és sima Mesh-en képkockánként programváltást okoz.

## Parancsok
`npx tsc --noEmit` · `npx vitest run tests/render.test.ts` · `npm run bench -- --to 1.2 --q "synth=2"` · `node out/render/prof2.ts "synth=1" "synth=1&dpr=0.75"` (mérési URL-kapcsolók: `samples`, `lamps`, `taps`, `dpr`, `q`) · `npm run -s shot -- out/render/s1.json out/render --q "synth=1"`
