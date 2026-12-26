# Architektúra

Böngészős H8 HÉV szimulátor: TypeScript + Vite + three.js 0.188 (`WebGLRenderer`). Futás közben nincs hálózati függőség.

## Koordináták (mindenkinek kötelező)

- **Világ:** `x` kelet, `y` észak, `h` magasság (m Bf.), méter, EOV-tengelyek. Origó: Örs kifelé megállópont (EOV 656764.963 / 239963.598).
- **three:** `X = x`, `Y = h`, `Z = -y`.
- **`s`:** ívhossz a vágány tengelyén, **menetirányban**. `out` = Örs→Gödöllő, `in` = Gödöllő→Örs. **`km`** = a kifelé vágány `s`-e; minden vonalhoz kötött dolgot erre vetítünk (`net.toKm`, `net.fromKm`).
- **Helyi keret** (`TrackPath.frame(s, lateral, up, ox, oy, oh)`): X jobbra, Y fel, −Z előre, origó a sínkoronán. Kocsinál ugyanez: origó a kocsi közepén, sínkorona-szinten, −Z a kocsi eleje.
- **Lebegő origó:** a világ tárgyai a `WorldView.root` gyerekei, abszolút koordinátákkal (JS double). A gyökér tolódik el; a GPU-ra csak darabhoz képest kis számok mennek. Float32 pufferbe abszolút koordinátát **tilos** írni.
- **Bal oldali közlekedés:** a kifelé vágány a bal; a befelé vágány tőle jobbra, kb. 4,45 m-re.

## Adatút

`reference/data` → `npm run data` (`tools/data/build.ts`, pálya: `tools/data/track.ts`) → `public/data`:
`track.json` (tengely 1 m-enként, magasság, túlemelés, sebesség, műtárgyak, mellékvágányok, kitérők, átjárók) · `dem.bin/json` · `osm.json` (helyi méterben) · `stations.json` · `timetable.json`.

## Modulok

| Mappa | Feladat | Fő belépő |
|---|---|---|
| `src/core` | típusok, koordináta, pálya, geometriaépítő, feliratatlasz | `types.ts`, `track.ts`, `mesh.ts`, `signs.ts` |
| `src/world` | terep + rétegek, workerben darabonként | `ground.ts`, `context.ts`, `layers.ts`, `layers/*` |
| `src/stations` | 20 egyedi megálló | `registry.ts`, `types.ts`, `sNN_*.ts`, `kit/` |
| `src/render` | jelenet, fény, árnyék, darabkezelő, anyagok, modellek, mérőpanel | `view.ts`, `materials.ts`, `models.ts` |
| `src/vehicle` | MXA kívül-belül, forgóvázak, ajtók | `train.ts`, `dims.ts` |
| `src/cab` | vezetőfülke, kezelőszervek | `cab.ts` |
| `src/sim` | fizika, vezetési logika, automata, forgalom, biztosítóberendezés (three nélkül) | `contract.ts`, `simulation.ts` |
| `src/app` | összerakás, kamera, bevitel, menü | `game.ts` |

### Világdarabok

- `line` (500 m a km-tengelyen), `area` (500×500 m-es négyzet), `global` (egyszer). A kamerától mért távolság alapján töltődnek be és ki.
- Egy **réteg** (`Layer`) egy darabhoz a `MeshBuilder`-be épít: `b.use(anyag, [tól, ig], árnyékvet)`, majd testek. Azonos anyag + sáv automatikusan egy rajzolási hívás. Ismétlődő tárgy: `b.inst('modell', mátrix)`.
- Láthatósági sáv: a kamera távolsága a darab befoglaló gömbjétől. A részletes dolgok kapjanak rövid sávot.
- Hibás réteg nem viszi el a többit (a hiba a konzolra és `__hev.errors`-ba kerül).
- Determinisztikus: véletlen csak `core/rng.ts`-ből, OSM-azonosítóból képzett maggal.
- A terep magasságát **csak** a `Ground.heightAt` adja.

### Anyagok, modellek

`registerMaterials({...})` és `registerModels({...})` a terület saját fájljából (`src/render/mat/<terület>.ts`, `src/render/mdl/<terület>.ts`), ezeket a `materials.ts` / `models.ts` importálja. Az UV méterben értendő. Textúra: kódból vagy reprodukálható szkriptből (`tools/`), `public/tex/<terület>/`, legfeljebb 2048². Fotóból csak a `reference/photos` képei használhatók, a felhasznált kép neve kerüljön a `public/data/credits_used.json`-ba.

### Szimuláció ↔ fülke ↔ jármű

`src/sim/contract.ts`: a fülke a `Controls`-t írja, a szimuláció olvassa, és az `Indicators`-t írja vissza. A vonatok `TrainPose`-ként jutnak a `TrainView`-hoz.

## Szabályok

- Importban mindig `.ts` kiterjesztés; csak törölhető TS-szintaxis (nincs `enum`, paraméter-tulajdonság, `namespace`), hogy a Node közvetlenül futtassa.
- `src/core/types.ts`, `src/sim/contract.ts`, `src/world/context.ts` és `src/world/layers.ts` szerződés: csak a koordinátor módosítja.
- Egy fájlnak egy gazdája van. Commitot csak a koordinátor készít.
- Keret: képkockánként ≤ 3 M háromszög és ≤ 300 rajzolási hívás **mindennel együtt**.

## Eszközök

- `npm run dev` · `npm run build` · `npm test` · `npm run data`
- `npm run shot -- spec.json out/mappa` – képernyőkép fej nélküli Chrome-mal (leírás: `tools/shot.ts` eleje). Saját szervert indít, több is futhat egyszerre.
- `npm run bench` – mérés automata vezetővel.
- URL-paraméterek: `station`, `dir=out|in`, `view=cab|saloon|outside|free`, `auto=1`, `time=14`, `units=1|2`, `livery=dark|turquoise`, `dpr`, `radius`, `layers=terrain,track,...`.
- Hibakereső felület: `window.__hev` (`src/app/game.ts` `api()`).

## Pontosság

`docs/PONTOSSAG.md`: minden jelentős elem A (mért/OSM/hivatalos), B (fotóról levezetett) vagy C (becslés) szintet kap.
