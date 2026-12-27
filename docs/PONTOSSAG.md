# Pontosság

Szintek: **A** mért / OSM / hivatalos adat · **B** fotóról vagy másodlagos forrásból levezetett · **C** becslés.

| Elem | Szint | Forrás, megjegyzés |
|---|---|---|
| Nyomvonal, peronhely, utak, épület-alaprajz | A | OpenStreetMap; tesztek: `tests/track*.test.ts` |
| Ajtóoldal megállónként | A/B | a megépített peronból és az OSM-ből, teszt őrzi (`tests/life.test.ts`); Örs, Cinkota, Kistarcsa fotóval egyeztetve |
| Induló vonat helye a végállomásokon | B | a vonat vége az ütközőbaknál, örsi fotók; a pontos távolság C |
| Vonal menti sáv: növényfal, támfal, rézsű, korlát, plakát | B | végigutazós fülkevideó (YouTube, tyyzOQkCWls, 2018. október), 10 másodpercenként; a szakaszhatár ±30–60 m, a magasságok C. 2018 óta változhatott |
| Oszlopok színe, betonaljas szakasz km 20,6–21,7 | B | ugyanaz a videó |
| Peronmagasság 0,20 m, meszelt szegély, peronkerítések | B/C | fotók és videó; a magasság fotóarány |
| Drótkerítés a vágányok között | B | videó; Rákosfalvánál kimaradt, mert ott az OSM vágánytávolsága (2,65–2,96 m) kisebb a valódinál, a kerítés nem férne el |
| Váltók: lemezek, csúcs, határjelző, állítómű | B/C | hely A (OSM), részletek fotó és videó, méretek C |
| Utastér | B | 2023-as H8 és Csömöri HÉV utastérfotók; belső méretek fotóarány (C) |
| IKEA homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 40657291) |
| Árkád homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 76136941) |
| Zuglói Egészségügyi Szolgálat homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 73220548) |
| CÉDRUS Vásárcsarnok homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 322473096) |
| Neumann János Informatikai Technikum homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 3800973) |
| Spar homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 286441729) |
| Boo Boo Szupermarket homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 787855767) |
| Pálvölgyi Digital homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 209578684) |
| Sárga sarokház üzletekkel homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 286529394) |
| Egyenként azonosított házak (70 db, `env/houses.ts`): szintszám, tetőforma, fal- és tetőszín | B | végigutazós fülkevideó (2018. október); a ház a menetidőből becsült helyből és a látószögből azonosítva, ±15 m, ezért sűrű házsorban a szomszéd is lehet a valódi. Hely és alaprajz A (OSM), ablakkiosztás és belső méretek C |
| A többi kb. 5800 épület homlokzata, színe, tetője | C | hely és alaprajz A (OSM); OSM-magasság vagy szintszám 5915-ből kb. 285 épületnél van. A színek uralkodó palettája a videóból (B), az egyes házaké becslés |
| Telkek kerítése, kapuja, a telekhatár helye | C | OSM-ben nincs; típusok a videó alapján |
| Mátyásföldi üzletsor, fehér ház homlokzata | B | fülkevideó 8:54; méretek C; hely és alaprajz A (OSM 209578704). 1.3.0-ig tévesen kék volt |
| Mátyásföldi üzletsor, kék ház homlokzata | B | fülkevideó 9:00; méretek C; hely és alaprajz A (OSM 1327616171) |
| Mátyásföldi üzletsor, fehér ház vörös tetővel homlokzata | B | fülkevideó 9:00; méretek C; hely és alaprajz A (OSM 1327616172) |
| Spar, Sashalom homlokzata | B | fülkevideó 7:28; méretek C; hely és alaprajz A (OSM 174757647) |
| Mátyásföldi üzletsor, zöld–sárga ház homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 1327616173) |
| Pack-Centrum homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 335506085) |
| Nagyicce üzletház homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 360477762) |
| Sashalmi piac homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 219520374) |
| Kertvárosi Egészségügyi Szolgálat homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 174818597) |
| CBA Mátyásföld homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 174818629) |
| Mátyás Központ homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 22320247) |
| Nándi konyhája homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 314167635) |
| Mátyásföld, Imre utca váró homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 987436016) |
| Cinkota felvételi épület homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 602557198) |
| Cinkota váróterem homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 602557191) |
| Decathlon homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 90038796) |
| Next Stop homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 89979533) |
| Kistarcsa Üzletház homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 627324466) |
| Oázis üzletház homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 688696199) |
| Kistarcsai Tanuszoda homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 730006803) |
| Penny homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 229103290) |
| Lidl homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 229103014) |
| Aldi homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 458160753) |
| Vis Vitalis Hotel homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 537202467) |
| Muskátli Garden Virágcenter homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 1454745041) |
| Kerepes, régi raktár homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 687556139) |
| Kerepes, raktár melléképülete homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 687556140) |
| Kerepes, narancs üzletsor homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 1489153898) |
| Gödöllői Királyi Kastély homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 107918884) |
| Rézgombos Üzletház homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 226399961) |
| Erzsébet Királyné Szálloda homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 3761075) |
| Művészetek Háza homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 9197056) |
| Gödöllő, Városháza homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 226399597) |
| Coop Gödöllő homlokzata | C | becslés, fotót nem találtam; hely és alaprajz A (OSM 226399595) |
| Gödöllői Városi Piac homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 272760496) |
| Gödöllői Rendőrkapitányság homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 3897212) |
| Palotakert Bútoráruház homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 437880553) |
| MATE Főépület homlokzata | B | fotó vagy fülkevideó alapján; méretek C; hely és alaprajz A (OSM 3893678) |
| Útátjárók burkolata | A/C | az út tengelye és szélessége OSM-ből (ahol nincs szélesség, becslés), magassága a sínkorona síkja; teszt őrzi (`tests/traffic.test.ts`) |
| Közúti jelzőlámpák helye | A | OSM; a program (fázisidők), az oszlopok pontos helye és a konzolos kivitel C |
| Jelzőlámpa összehangolása a HÉV-sorompóval | C | szokásos megoldás, a valódi program nem ismert |
| Fényjelzők helye | A | OSM; működésük egyszerűsített térköz (C) |
| Autók, buszok, utasok típusa, száma, sebessége | C | szokásos méretek és napszaki becslés |
| Menetrend, közlekedő vonatok | A | BKK GTFS |
| Kocsik rugózása, dőlése, zökkenése | C | tömeg–rugó–csillapító modell (`src/sim/ride.ts`), a saját metrós játékból továbbvive; a gerjesztés helye valós (ív, túlemelés, kitérő), az erőssége és a 25 m-es illesztéstáv becslés |
| Hangok | C | kódból előállított, nem MXA-felvétel |

## Fotó kell a felhasználótól

- **Gödöllő, Szabadság tér:** a Commons-index 50 képe mind az „A Nagy Világ” falfestmény-sorozat. Két kép aluljárót mutat, a HÉV-peron, a névtábla és a megálló környezete nem látszik. Kell: peron mindkét irányból, névtábla, feljáró a vágányok felől.


- **Fontos épületek homlokzata:** a C jelűekről képkereséssel sem találtam használható képet: Spar, Boo Boo Szupermarket, Pálvölgyi Digital, Pack-Centrum, Nagyicce üzletház, CBA Mátyásföld, Mátyás Központ, Next Stop, Kistarcsai Tanuszoda, Penny, Lidl, Aldi, Coop Gödöllő.
- **Gödöllői kastély saroktornyai** és az **Árkád keleti szárnya**: a formájuk fotóról, a pontos helyük becslés.
