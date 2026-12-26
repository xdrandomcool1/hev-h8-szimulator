# Átadás: szimuláció (`sim`)

Állapot: 2026-12-26. A próbaváltozat `src/sim/simulation.ts` le van váltva. `createSimulation(world, options)` aláírása változatlan. A `contract.ts` érintetlen.

## Kész
- Fizika three nélkül, Node-ban: tömeg (M 33,5 t, P 24 t), 2×4×100 kW / kisegység, Davis + emelkedő (`TrackPath.at.grade`) + ív (`curvature`), tapadás/perdülés, homokoló, Vmax 70 km/h.
- Vezetés: villa, menetgomb 3 állás, 23 kontaktor áramfüggő léptetéssel, `contactor` esemény, villamos fék LE/1–4, pótkocsi EP a 3–4. állásban, Knorr D2, főlégtartály, légsűrítő.
- Indulás csak oldott fékkel, zárt ajtóval, fent lévő áramszedővel, bekapcsolt főáramkörrel, villa nem 0/X.
- Ajtó csak állva, a `stations.json` peronoldalán; `doorL`/`doorR` a menetirány szerinti bal/jobb.
- Automata vezető csak `controls.set`-tel vezet. Mindkét irány, 20 megálló, korlát, 46–50 perc.
- Forgalom: `timetable.json` H8 járatai a `day` + `timeOfDay` szerint. H9 csak az Örs–Cinkota közös szakaszon (H8-as megállónevek); a Csömör-ág nincs a pályában.
- `crossing(node)`: közeledésre warning, érkezés előtt zár, távozás után nyit.
- Tesztek: `tests/sim.test.ts`. `npx tsc --noEmit` hibátlan, `npx vitest run` 67/67.

## Fájlok
`src/sim/simulation.ts`, `physics.ts`, `drive.ts`, `pneumatics.ts`, `doors.ts`, `autopilot.ts`, `traffic.ts`, `crossings.ts`, `tests/sim.test.ts`. A `src/render/dyn/signals.ts` nem kellett: a sorompót a `crossings.ts` a `sim.crossing()`-ből olvassa.

## Mérés (Node, 14:00, hétköznap, kisegység)
| Irány | Menetidő | Max. korláttúllépés | Megállási hiba |
|---|---|---|---|
| kifelé | 46,57 perc | 2,14 km/h | ≤ 0,75 m |
| befelé | 47,32 perc | 2,26 km/h | ≤ 0,96 m |

Gyorsulás 2–40 km/h: 0,52 m/s² (ADATLAP 0,62 a 0–55 sávra). Üzemi Knorr 9: 1,31 m/s².

## Döntések
- H9: csak közös szakasz, Csömör nélkül.
- Örs peronadat hiányzik: kifelé jobb, befelé bal (középperon, C).
- A saját vonat a hozzá legközelebbi H8 járatot kihagyja a traffic-ból, hogy ne ütközzön önmagával.

## PONTOSSAG
| Elem | Szint | Forrás |
|---|---|---|
| Tömeg, teljesítmény, Vmax, hossz | A | ADATLAP / MXA |
| Gyorsulás/fék cél | A | ADATLAP; a modell közelíti |
| Davis, tapadás, kontaktor-idő, Knorr időállandó | C | becslés, illesztve |
| Peronoldal | A | stations.json; Örs C |
| Menetrend H8/H9 | A | public/data/timetable.json |
| Sorompó előzárási idő | C | ~18–28 s |

## Hiány / gyenge
- Kontaktor- és fékezési időállandók C szintűek, fülkés videó alapján finomíthatók.
- Jelzők (OSM 62) nincsenek bekötve; a nyílt vonal biztosítása hiányos az adatban is.
- Éberségi berendezés nincs modellezve.

## Szerződésmódosítás
Nincs kötelező kérés. Opcionális: `Indicators`-ba kerékperdülés mértéke; `StartOptions`-ba időjárás a tapadáshoz.
