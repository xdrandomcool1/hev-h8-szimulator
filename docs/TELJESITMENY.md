# Teljesítmény

**Állapot: a cél (p95 ≤ 12 ms munkaidő ~2 M háromszöggel, 60 FPS) NEM teljesül, illetve nincs igazolva.** A teljes vonal mérése (`--full`) még nem futott le.

`npm run bench`, látható ablak, 2592×1675, magas minőség, 60 km/h, 0,6–1,1 km, `synth=3`, 2026-12-26 19:26, M1 Pro. Mérés közben más munkások is futottak (1 perces terhelés 12–20 egy 8 magos gépen), ezért a számok rosszabbak lehetnek a valósnál; hogy mennyivel, nem tudjuk.

| ms | medián | p95 | p99 | max |
|---|---|---|---|---|
| fülke, munka (JS + GPU végéig) | 17,5 | 20,5 | 22,8 | 152 |
| fülke, JS | 1,7 | 2,6 | 5,1 | 31,5 |
| külső, munka | 15,7 | 21,0 | 24,9 | 43,0 |
| külső, JS | 1,4 | 4,3 | 5,2 | 24,9 |

- 25 ms feletti képkockaköz: fülke 93 az 1659-ből, külső 77 az 1814-ből.
- Csúcs: 163 hívás (keret 300), 1,24 M háromszög (keret 3 M). A 2 M-s elfogadási terhelést ez nem éri el.
- Szűk hely: a képpontshader. `dpr=0.75`-tel a képkocka ~40–50 %-kal rövidebb; a JS és a vágás (~0,5 ms) mellékes.
- A `GPU` sor (időzítő) ugyanitt 25,5 / 22,7 ms mediánt adott, többet, mint a teljes munkaidő: ez ellentmondás, az időzítőt addig ne használd döntésre, amíg nincs tisztázva.
- 500 m-en a JS-heap és a geometriaszám érdemben nem nőtt; ekkora szakasz a szivárgás kizárásához kevés.
