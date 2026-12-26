# Átadás: Sashalom – Mátyásföld alsó (megálló 3–6)

Állapot: 2026-12-26. A tartalék (`fallbackStation`) le van cserélve a négy saját modellre. Közös kit: `src/stations/kit`.

## Fájlok
- `src/stations/s03_sashalom.ts`
- `src/stations/s04_matyasfold_repuloter.ts`
- `src/stations/s05_matyasfold_imre.ts`
- `src/stations/s06_matyasfold_also.ts`

## Megállónként
**Sashalom.** Két oldalperon az OSM-élek `s`-tartományán, aszfalt, fehér szegély, sárga vonal. Hálós korlát. Tarka léckerítés a ház (OSM 362724249) előtt. Halványzöld szolgálati épület a befelé peron mögött (C: fotóarány, OSM-ben nincs külön váróépület). Figyelmeztető tábla az átjárónál.

**Mátyásföld, repülőtér.** Két oldalperon, üveges váró mindkét oldalon (OSM shelter=yes). Nándi konyhája felirat (OSM 314167635). Baross Gábor utcai átjáró sárga-fekete oszlopai. 30-as zóna tábla.

**Mátyásföld, Imre utca.** Két oldalperon. Üveges váró a befelé peronon (fotó). Kék névtábla és Café-felirat az állomásépületen (OSM 987436016). B+R (OSM 13256750208). Sárga-fekete korlát a gyalogátjárónál.

**Mátyásföld alsó.** Eltolt oldalperonok. Üveges várók. Kőfeszület kovácsoltvas kerítéssel (hely C). B+R (OSM 13256750211). 30-as tábla.

## Peron és vágány
Belső él 1,55 m a vágánytengelytől (C, kit `EDGE_CLEAR`). A peron a vágány felé nem nyúlik.

## Overrides (kérés, a fájlt nem írtam)
Az általános épületréteg kihagyásához javasolt OSM-azonosítók, ha a saját tömeg kellene a generikus helyett:
- 362724249 Sashalom, ház a tarka kerítés mögött (nem cseréltem, csak a kerítés készült)
- 314167635 Nándi konyhája
- 987436016 Imre utca megállóépület
- 1175920901 Mátyásföld alsó, rózsaszín ház a feszület közelében (nem modelleztem újra)

Jelenleg egyik sincs az `overrides.ts`-ben.

## Képek
- első kör: `out/m03/r1/` (`s03_a.png` … `s06_c.png`)
- második kör: `out/m03/r2/` (`s03_plat.png`, `s03_fence.png`, `s03_cross.png`, `s04_plat.png`, `s04_nandi.png`, `s04_cross.png`, `s05_plat.png`, `s05_house.png`, `s05_cross.png`, `s06_out.png`, `s06_in.png`, `s06_cross.png`)
- fotó–játék egymás mellett: `out/m03/compare/s03.jpg` … `s06.jpg`
- 4K spec: `out/m03/spec4k.json` → `out/m03/4k/` (ha a GPU-szünet engedi)
- harmadik kör spec: `out/m03/spec3.json` → `out/m03/r3/`
- referencia kicsinyítve: `out/m03/ref/`

## PONTOSSAG
| elem | A/B/C | forrás |
|---|---|---|
| peron `s`-tartomány, oldal | A | `stations.json` / OSM peronélek |
| peron belső él 1,55 m | C | űrszelvény, kit |
| peronmagasság 0,30 m | C | ADATLAP: nincs mért adat |
| aszfalt, fehér szegély, sárga vonal | B | Sashalom, Imre, alsó fotók 2023 |
| hálós korlát | B | Sashalom, repülőtér, alsó fotók |
| tarka léckerítés | B | Sashalom 2023-10-02; hossz C |
| üveges váró | B | Imre, alsó fotók; méret C (kit) |
| kék névtábla | B | Imre utca fotó; méret C |
| Nándi konyhája felirat | B | 2023 fotók |
| feszület | B | alsó 2023-10-04; hely C |
| B+R | A | OSM node 13256750208, 13256750211 |
| átjárók km | A | `track.json` crossings |

## Hiány / gyenge
- A környező házak az általános épületrétegből jönnek, nem 1:1 homlokzatok.
- Sashalom szolgálati épület mérete és helye C.
- Feszület helye C.
- Peronmagasság C.
- A 3. képes kör és a 4K a jelentéskor az `out/.pause-gpu` miatt nem futott le; a 2. kör képei megvannak.
- `npx tsc --noEmit`: hibátlan. Peronél a 3–6. megállón ≥ 1,55 m (mért worst 1,55 m).
