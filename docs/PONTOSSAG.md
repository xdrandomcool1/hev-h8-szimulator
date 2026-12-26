# Pontosság

Szintek: **A** mért / OSM / hivatalos adat · **B** fotóról vagy másodlagos forrásból levezetett · **C** becslés.

| Elem | Szint | Forrás, megjegyzés |
|---|---|---|
| Nyomvonal, peronhely, utak, épület-alaprajz | A | OpenStreetMap; tesztek: `tests/track*.test.ts` |
| Ajtóoldal megállónként | A/B | a megépített peronból és az OSM-ből, teszt őrzi (`tests/life.test.ts`); Örs, Cinkota, Kistarcsa fotóval egyeztetve |
| Induló vonat helye a végállomásokon | B | a vonat vége az ütközőbaknál, örsi fotók; a pontos távolság C |
| Vonal menti növényzet sűrűsége szakaszonként | B/C | Rákosfalva–Nagyicce, Cinkota–Ilonatelep, Kistarcsa, Szentjakab fotóról; a többi becslés |
| Fényjelzők helye | A | OSM; működésük egyszerűsített térköz (C) |
| Autók, buszok, utasok típusa, száma, sebessége | C | szokásos méretek és napszaki becslés |
| Menetrend, közlekedő vonatok | A | BKK GTFS |
| Hangok | C | kódból előállított, nem MXA-felvétel |
| IKEA homlokzata | B | fotó; hely és alaprajz A (OSM 40657291) |
| Árkád homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 76136941) |
| Zuglói Egészségügyi Szolgálat homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 73220548) |
| CÉDRUS Vásárcsarnok homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 322473096) |
| Neumann János Informatikai Technikum homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 3800973) |
| Spar homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 286441729) |
| Boo Boo Szupermarket homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 787855767) |
| Pálvölgyi Digital homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 209578684) |
| Pack-Centrum homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 335506085) |
| Nagyicce üzletház homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 360477762) |
| Sashalmi piac homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 219520374) |
| Kertvárosi Egészségügyi Szolgálat homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 174818597) |
| CBA Mátyásföld homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 174818629) |
| Mátyás Központ homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 22320247) |
| Nándi konyhája homlokzata | B | fotó; hely és alaprajz A (OSM 314167635) |
| Cinkota felvételi épület homlokzata | B | fotó; hely és alaprajz A (OSM 602557198) |
| Cinkota váróterem homlokzata | B | fotó; hely és alaprajz A (OSM 602557191) |
| Decathlon homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 90038796) |
| Next Stop homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 89979533) |
| Kistarcsa Üzletház homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 627324466) |
| Oázis üzletház homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 688696199) |
| Kistarcsai Tanuszoda homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 730006803) |
| Penny homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 229103290) |
| Lidl homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 229103014) |
| Aldi homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 458160753) |
| Vis Vitalis Hotel homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 537202467) |
| Gödöllői Királyi Kastély homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 107918884) |
| Rézgombos Üzletház homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 226399961) |
| Erzsébet Királyné Szálloda homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 3761075) |
| Művészetek Háza homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 9197056) |
| Gödöllő, Városháza homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 226399597) |
| Coop Gödöllő homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 226399595) |
| Gödöllői Városi Piac homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 272760496) |
| Gödöllői Rendőrkapitányság homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 3897212) |
| Palotakert Bútoráruház homlokzata | C | becslés, fotó kell; hely és alaprajz A (OSM 437880553) |
| MATE Főépület homlokzata | B | fotó; hely és alaprajz A (OSM 3893678) |

## Fotó kell a felhasználótól

- **Gödöllő, Szabadság tér:** a Commons-index 50 képe mind az „A Nagy Világ” falfestmény-sorozat. Két kép aluljárót mutat, a HÉV-peron, a névtábla és a megálló környezete nem látszik. Kell: peron mindkét irányból, névtábla, feljáró a vágányok felől.


- **Fontos épületek homlokzata:** a fenti táblában C jelölésű épületekről nincs szabad licencű fotónk. Elsőként ezek kellenének: Neumann János Technikum, Árkád, Gödöllői Királyi Kastély, gödöllői Városháza, Művészetek Háza, kistarcsai Tanuszoda.
