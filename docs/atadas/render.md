# Átadás: megjelenítés (`render`)

Állapot: 2026-12-26 kb. 21:15. A képpontshader nappali költségéből lekerült a lámpaciklus, a stochastic mintavétel közelre került. A 60 FPS / p95 ≤ 16,7 ms cél **NEM teljesül**. A teljes vonal (`--full`) **nem futott**.

## Kész (kód megvan)
- `src/render/chunks.ts`: nappal kimarad a pont- és reflektorlámpa képpontciklusa (`hevLit`, `?lampskip=0` visszakapcsolja). Az árnyék, pára, AgX megvan.
- `src/render/pbr.ts`: `HEV_STOCHASTIC` define végre be van kötve (eddig a cache kulcs változott, a shader nem). Alap: stochastic csak 56 m-en belül (`?stochfar=`, `?stoch=0`).
- `src/render/lights.ts`: nappal a lámpák és a fényszóró `visible=false`.
- `tools/bench.ts`: `waitReady` 480 s (synth=3 betöltéshez).
- Képek, km 1,0, ugyanaz a hely: `out/render/km1_del_fulke.png`, `km1_del_kulso.png`, `km1_reggel_*`, `km1_este_*`. Megnézve: nappal a fülke olvasható; este olvasható; **reggel a fülke túlexponált**, a nap a szélvédőn kiégeti a pályát. Referenciafotóval nem vetettem össze.

## Nincs kész
1. p95 ≤ 16,7 ms dpr 1,5 mellett. Mért rövid szakasz: fülke 19,5 ms, külső 18,0 ms (0,6–1,1 km, synth=3, terhelés ~7).
2. Teljes vonal `--full --view both` nem futott.
3. Változónkénti mérés hiányos: `taps`, `lamps`, `lampskip`, `stoch`, `q=medium` nincs kész szám. A dpr/MSAA sorok terheltek, lásd `docs/TELJESITMENY.md`.
4. A reggeli fülkekép olvashatatlan a becsillanástól (expozíció / napkorong). Nem nyúltam az expozícióhoz, mert a nappali kép így olvasható.

## Ismert hibák, kockázatok
- `env_ground` NaN: ezen a körön a konzol nem jelezte. A `pack.ts` kihagyja. Ha újra előjön, a terep-munkásé.
- `glBlitFramebuffer`: `internalFormat = 'RGBA8'` megvan; a mostani futások konzolján nem volt formátumhiba.
- Nagy `bufferSubData`: rövid szakasz feltöltés max 2,0 ms. Teljes vonalon nincs mérve.

## Következő lépések
1. Terheletlen gépen, `out/.pause-gpu` nélkül: `taps=4`, `lampskip=0`, `stoch=0`, `q=medium` újramérése. 2. Ha a rövid p95 közelít 16,7-hez: `npm run bench -- --full --view both`. 3. Reggeli expozíció. 4. `env_ground` shader költsége (6 réteg × 2 albedo) — a terep anyaga, egyeztetés kell.

**Érvényes mérés: `docs/TELJESITMENY.md`.** GPU-időzítőt döntésre ne használd.

## Mért számok (rövid szakasz, javítás után, terhelés ~7)
| mérés | medián | p95 | p99 | max (ms) |
|---|---|---|---|---|
| fülke, munka | 13,7 | 19,5 | 21,5 | 517 |
| külső, munka | 14,5 | 18,0 | 19,0 | 37,9 |

Cél: p95 ≤ 16,7, p99 ≤ 20, teljes vonal. **Nem teljesült.**

## Parancsok
`npx tsc --noEmit` · `npx vitest run tests/render.test.ts` · `npm run bench -- --from 0.6 --to 1.1 --view both --q "synth=3"` · `npm run -s shot -- out/render/napszak.json out/render --w 1600 --h 1000 --dpr 1`
Mérési URL: `samples`, `lamps`, `taps`, `dpr`, `q`, `lampskip`, `stoch`, `stochfar`.
