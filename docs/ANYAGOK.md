# Anyagok, modellek, textúrák

Mindenki a **saját** fájljában regisztrál (`src/render/mat/<terület>.ts`, `src/render/mdl/<terület>.ts`), a segédek itt vannak:

| Fájl | Mit ad |
|---|---|
| `src/render/pbr.ts` | `tiledStandard`, `foliage`, `glass`, `wire` |
| `src/render/textures.ts` | `tex('terület/név.webp', { srgb })`: gyorstárazott betöltés, a játék indulás előtt megvárja és feltölti |
| `src/render/shared.ts` | `HEV`: élő uniformok (idő, éjszaka, zajtextúra) saját shaderhez |
| `tools/tex/lib.ts` | csempézhető zaj → albedó / normál / ORM WebP |
| `tools/tex/render.ts` | minta: zúzottkő, aszfalt, beton, gyep (`node tools/tex/render.ts`), kimenet `public/tex/render/` |

## Anyag

```ts
import { registerMaterials } from '../materials.ts';
import { tiledStandard, wire } from '../pbr.ts';
registerMaterials({
  ballast: () => tiledStandard({ map: 'render/ballast_albedo.webp', normalMap: 'render/ballast_normal.webp', ormMap: 'render/ballast_orm.webp',
    scale: 1.2, antiTile: 'stochastic', macro: { size: 14, amount: 0.22, hue: 0.2 } }),
  tegla: () => tiledStandard({ map: 'buildings/tegla_albedo.webp', normalMap: 'buildings/tegla_normal.webp', scale: [2, 1.5], macro: { size: 6, amount: 0.12 } }),
  munkavezetek: () => wire({ radius: 0.006 }),
});
```

- **UV = méter** (a `MeshBuilder` így adja). `scale`: hány méter a textúra egy ismétlődése; `[u, v]` is lehet. Ne állíts `texture.repeat`-et: a textúra közös, a léptéket az anyag tartja.
- **`antiTile`**: `'stochastic'` rendezetlen felülethez (fű, föld, kő, beton, aszfalt): két eltolt mintát kever, a csempézés eltűnik, kb. kétszer annyi mintavétel. Rendezett mintához (tégla, cserép, térkő, deszka) `'none'` (alap), mert szétvágná a mintát.
- **`macro`**: nagy léptékű foltosság. `size` 5–40 m, `amount` 0,1–0,35, `hue` 0–0,5, `rough` ±0,1. Ezért a textúrában **ne** legyen nagy folt: attól lesz látható az ismétlődés.
- A csúcsszín (`b.color(...)`) szorzódik az anyag színével: házanként más árnyalat ugyanazzal az anyaggal, plusz költség nélkül.
- **`ormMap`**: R = AO, G = érdesség, B = fémesség egy képben.
- **`night: true`**: az emisszió csak sötétben világít (ablak, lámpabura). A bura maga is világít, a környezetét a lámpák fénye (lásd lent) világítja meg.
- **`layerBias: 1..4`**: egymásra fektetett lapokhoz (út a terepen 1, burkolati jel 2). Nem kell centiket emelni.
- **`foliage({ map })`**: kivágott lomb szélmozgással, átütő napfénnyel, simított éllel. Az UV itt 0..1.
- **`glass()`**: átlátszó üveg, csak közelre és kevés helyre. Távoli ablak legyen sötét, sima, nem átlátszó `tiledStandard({ roughness: 0.08, color: 0x20282c })`: tükrözi az eget és olcsó.
- **`wire({ radius })`**: a vezeték sosem lesz egy képpontnál vékonyabb, helyette halványul. 3–4 oldalú cső elég; a csúcsnormális legyen sugárirányú (a `b.tube` ilyet ad).
- Sima `MeshStandardMaterial` is használható. A lépcsőzetes árnyék, a pára, a környezeti fény és a tónusleképezés **minden** three-anyagon magától működik. Saját `onBeforeCompile`-nál ne cseréld a `project_vertex`, `worldpos_vertex`, `batching_*` darabokat; a csúcs mozgatását a `#include <begin_vertex>` után, a `transformed`-en végezd.
- Egy anyagpéldány vagy világdarabon/példányon, vagy sima `Mesh`-en szerepeljen, ne mindkettőn: a kettő közti váltás képkockánként új shaderkiválasztást jelent.
- `transparent: true` csak ha muszáj (nem takar, nem rendezhető olcsón). Kivágáshoz `alphaTest`.

## Láthatósági sáv (`b.use(anyag, [tól, ig], árnyékvet)`)

- A távolság **cellánként** értendő, nem darabonként: a kirajzoló 32 / 64 / 128 m-es, világhoz rögzített négyzetrácsra vágja a sávos részeket (80 m alatti határnál 32, 300 m alatt 64, fölötte 128 m-es cella), és a kamera távolságát a cella széléig méri. A megadott távolságig **biztosan** látszik a tárgy, legfeljebb egy cellaátlóval tovább.
- LOD-pár: a közeli `[0, X]` és a távoli `[X, Y]` **ugyanazt az X-et** kapja: így mindig pontosan az egyik látszik.
- Tájékoztató határok 60° látószögnél: 1 cm-es részlet 20 m, 5 cm-es 80 m, 20 cm-es 300 m, 1 m-es 1500 m.
- Árnyékot csak az vessen, aminek látszik: apróság, lapos felület (`cast = false`).

## Példányosított modell

- `registerModels({ kulcs: () => [{ to: 60, parts: [...] }, { to: 250, parts: [...] }, { to: 2500, parts: [...] }] })`. Minden LOD minden `part`-ja = 1 rajzolási hívás (árnyékmenetenként még egy), akárhány példány van. Egy modellben 1–3 anyag legyen.
- A példány mátrixa lehet elforgatott és nyújtott, de tükrözött (negatív determinánsú) nem.
- **Lámpa**: `registerModels({ lampa: () => LODok }, { lampa: [{ x: 0, y: 5.2, z: 1.1, color: 0xffd9a0, intensity: 1, range: 18 }] })`. A második paraméter a fényforrások helye a modell keretében. Éjjel a kamerához legközelebbi néhány ad valódi fényt, a többi fénypontként látszik.

## Textúra készítése

`tools/tex/lib.ts`: `perlin`, `fbm`, `cells` (mind csempézhető, egész rácsszámmal), `Field`, `cavity` (AO a magasságból), `save(terület, név, {...})`. A magasság és a csempeméret **méterben** értendő, így a normáltérkép fizikailag helyes. Előnézet 3×3 csempével: `out/tex/<név>.png`: ezen látszik az ismétlődés, nézd meg.

- Felbontás: 1024² az alap (mipmappel 5,6 MB a GPU-n), 2048² (22 MB) csak közelről nézett, nagy felületre, 512² apróságra. Az egész játék textúrakerete 500 MB.
- Egy textúrát több anyag is használhat más `scale`/`color`/`macro` értékkel.
- Az albedó legyen fakó és világítatlan: friss aszfalt ~0,05, öreg aszfalt ~0,12, beton ~0,35, fehér festék ~0,75 lineáris fényvisszaverés. Árnyékot, fényt ne fess bele, csak AO-t az ORM-be.
