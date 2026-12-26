# H8 HÉV: adatlap a szimulátorhoz
Összeállítva: 2026-12-26. Megbízhatóság: **A** = mért/hivatalos/OSM-adat, **B** = fotóról vagy másodlagos forrásból, **C** = becslés, ellenőrizendő.

## 1. Vonal
| Tény | Érték | Szint | Forrás |
|---|---|---|---|
| Hossz (Örs vezér tere → Gödöllő, tengelyvonal) | 24 713 m (EOV-vetület), 24 670 m (gömbi) | A | OSM 1647375; a GTFS-alakzat 24 472 m a két végállomás közt. A Wikipédia 25,6 km-t ír, ne ezt használd |
| Megállók | 20 | A | OSM + GTFS |
| Vágányok | végig kétvágányú, **bal oldali közlekedés** | A | az OSM-ben az ellenirányú vágány mind az 522 vizsgált ponton jobbra esik; hu.wikipedia |
| Vágánytengely-távolság | medián 4,45 m | A | számolt |
| Nyomtáv / felsővezeték | 1435 mm / 1100 V DC (járműnévleges 1000 V) | A | OSM, MÁV-HÉV-dokumentum a Wikipédián át |
| Pályasebesség | alap 60 km/h; helyi 20/30/40/50 a `track_centerlines.json` `segments` részében | A/B | a 60-as címke ~10,5 km-en van meg, a többi címkézetlen |
| Legnagyobb emelkedő | 35 ‰, Cinkota–Ilonatelep–Kistarcsa között (kavicsbányai átvágás) | B | hu.wikipedia |
| Magasság | Örs ~120 m, tetőpont ~268 m (17. km, Mogyoród), Gödöllő ~210 m | B | Copernicus GLO-30, simítva |
| Legszűkebb ívek | R≈100 m (23,8–24,0 km, Palotakert előtt), R≈165 m (23,5 km), R≈250 m (16,95–17,46 km, Mogyoród) | B | számolt |
| Szelvénykövek | terepi szelvény = saját `s` + ~7,95 km (21,3 és 32,6 km között állandó, ±10 m-es leolvasással) | A | OSM milestone; ez igazolja a hossztengelyt |
| Menetidő | kifelé 47–48 perc, befelé 46–48 perc | A | BKK GTFS, 2027-01-12 |
| 2026. őszi felújítás | ~750 m Mátyásföld alsó és Cinkota között: új sín, betonalj, zúzottkő, felsővezeték-szigetelők | B | vg.hu, 2026-10-25 |

A simított domborzatból Ilonatelepnél 41 ‰ jön ki, mert a GLO-30 **felszínmodell** (fák, házak benne vannak). A pályaprofilt 35 ‰-re kell korlátozni.

## 2. Megállók (kifelé, `s` méterben)
Peronoldal, hossz, koordináta, menetidő mindkét irányra: `data/stations.json`.

0 Örs vezér tere 18 · 1 Rákosfalva 1124 · 2 Nagyicce 2324 · 3 Sashalom 3241 · 4 Mátyásföld, repülőtér 4446 · 5 Mátyásföld, Imre utca 4909 · 6 Mátyásföld alsó 5496 · 7 Cinkota 6344 · 8 Ilonatelep 7622 · 9 Kistarcsa, kórház 9644 · 10 Kistarcsa 10684 · 11 Zsófialiget 11119 · 12 Kerepes 11898 · 13 Szilasliget 13820 · 14 Mogyoród 17040 · 15 Szentjakab 18547 · 16 Gödöllő, Erzsébet park 22675 · 17 Gödöllő, Szabadság tér 23214 · 18 Gödöllő, Palotakert 24057 · 19 Gödöllő 24706

**Örs vezér tere** (B, fotó 2025–2026): fejállomás. Széles középperon az 1. és 2. vágány között, V-alakban emelkedő, középoszlopos acél peronteterő, kék „Örs vezér tere” tábla, alatta zöld keretes AUTOCOM kijelző; a 3. vágány külön, a Kerepesi út felől. Szürke ütközőbakok kerek jelzőtárcsával, kék vágányszámtáblák, zöld csőkorlát, térkő burkolat, zöld rácsos felsővezeték-oszlopok, gyalogos felüljáró, mellette a Sugár. OSM-peronélek: 1575806010 (1.), 1575806011 (2.), 1575806022 (3.).

## 3. Jármű: LEW MXA (M + P + M), forrás: hu.wikipedia „LEW MX és MXA” (B, ha más nincs írva)
| Adat | Érték |
|---|---|
| Kocsihossz (M és P) | 17 810 mm |
| Háromrészes vonat („kisegység”) | 53 430 mm; két kisegység = „nagyegység” |
| Szélesség / magasság | 2680 / 3300 mm (a magasság vonatkoztatása nem ismert, fotóarányból ellenőrizd: C) |
| Padlómagasság | 825 mm |
| Forgócsaptáv / tengelytáv a forgóvázban | 9800 / 2000 mm |
| Kocsi össztengelytáv | 11 800 mm |
| Kerékátmérő | 700 mm |
| Tömeg | M 33,5 t, P 24 t |
| Hajtás | motorkocsinként 4 × 100 kW, Bo'Bo' |
| Vmax | 70 km/h |
| Gyorsulás / fékezés | 0,62 m/s² (0–55 km/h) / 1,3 m/s² |
| Ajtók | kétszárnyú, falba tolódó, 2 × 600 mm |
| Üléshely | M 57, P 66, vonat 180; ülésosztás 1462 mm |
| Áramszedők | **a pótkocsi tetején** (MXA), kettős csúszóbetéttel |
| Homlok | háromrészes szélvédő; Scharfenberg-kapcsoló; kocsik közt rövidkapcsolás |
| Pályaszámok | 901–1000 és 1101–1150; H8-fotón igazolt: 911, 1000 |
| Festés | két változat a fotókon: sötétzöld–fehér (1000) és türkizzöld–fehér (911) |
| Kocsivégi visszajelzők | narancs = ajtó nyitva, 2 vörös = forgóvázankénti légfék, kék = rögzítőfék |

### Vezetés logikája
- **Menetgomb**, 3 állás: elengedve kikapcsol (visszaléptetés 1–3 s); középen indulásnál tolató fokozat (~20 km/h-ig), menet közben az aktuális fokozat tartása; lenyomva felléptet a villával kijelölt határig, motoráramtól függően.
- **Villa** (menetfokozat-kiválasztó): 0, X (előkészítő), tolató, soros (1–12.), párhuzamos (13–20.), sönt (21–23.). Hátramenetben csak tolató és soros.
- Indulás feltétele: villa nem 0/X, minden fék oldva, menet-fék váltó menetben, **ajtók zárva**.
- **Villamos fékkar**: 0, LE (sebességtartás 55–60 km/h körül), 1–4; kilincsművel rögzíthető. A pótkocsi EP-féke az 5. fékfokozattól segít (1,8 bar az 1–2., 3,6 bar a 3–4. állásban).
- **Knorr D2 fékezőszelep** (főfék): gyorstöltő, menet, közép, üzemi 1–9, gyorsfék.
- Jellegzetes hang: a kontaktorok kattogása behallatszik az utastérbe.

### Vezetőfülke (B, két fotó: `photos/41_mxa_cab/`)
A 2023-as kép H8-as kocsi (balról jobbra néz), a 2011-es csepeli MXA (a pult jobb fele). Élénkkék, enyhén kopott lemezpult és hátfal; középen a vezetőülés.
- Bal pultrész: Ganz KK forgókapcsolók fehér lapon, gravírozott táblákkal; hat billenőkapcsoló egy sávban; három döntött műszer közös kék dobozban; piros nyomógomb; két elefántcsontszínű gomb.
- Középen: elefántcsontszínű, ívelt kar (feltehetően a villamos fékkar), mellette köríves skálás kezelő „Hátra” felirattal és gombafejű kezelő (feltehetően villa és menetgomb: **C, igazolandó**).
- Jobb pultrész: színes jelzőlámpasor, négy álló skálás műszer, digitális kijelző, hattyúnyak-mikrofon, tíz billenőkapcsoló.
- Jobb szélen: nyitott Knorr fékezőszelep fekete fogantyúval, piros csap, rádió + utastájékoztató vezérlő, kör manométer.
- Szélvédőosztók, ablaktörlő, sötét roló, külső tükör, lehúzható oldalablak, falra szerelt fa irattartó.
- A `szuperhév` nevű képek a felújított H5-ös egységet mutatják: **a H8-hoz nem használhatók**.

## 4. Amihez nincs megbízható adat
- Épületmagasság: 5915 épületből 18-nál van magasság, 267-nél szintszám. A többi becslés.
- Jelzők: az OSM 62 jelzőt ismer (főként jelzőtáblák Örsnél), a nyílt vonal nagy része hiányos.
- **Szentjakab**: használható szabad fotót nem találtam.
- Vezetőfülke- és pultméretek mm-ben: nincs forrás, csak fotóarány.
- Peronmagasság: a HÉV-peronokra nem találtam adatot.

## 5. Videók (csak megnézésre, letölteni nem)
- Teljes út: https://www.youtube.com/watch?v=DYp39PssSSs , https://www.youtube.com/watch?v=mALb0tvOT-Y , https://www.youtube.com/watch?v=AJNrzA845H8
- MXA vezetőállásból (H5-ös vonal, a kezeléshez): https://www.youtube.com/watch?v=jVMc50vJYuU
- Örs–Cinkota: https://www.youtube.com/watch?v=HkyPay2PNog · Rákosfalva: https://www.youtube.com/watch?v=utaVy6O9qkc

A videók tartalmát nem néztem végig, a leírás a cím és a keresési találat alapján készült.

## 6. Források és licencek
- © OpenStreetMap közreműködők, ODbL · Copernicus DEM GLO-30 (ESA/Airbus) · BKK GTFS (feed 2923.20261226)
- Wikimedia Commons fotók: szerző és licenc képenként a `data/photos_index.json`-ban (többségük CC BY-SA: textúraként felhasználva név + licenc feltüntetése kötelező)
- https://hu.wikipedia.org/wiki/LEW_MX_és_MXA · https://hu.wikipedia.org/wiki/H8-as_és_H9-es_HÉV · https://www.vg.hu/vilaggazdasag-magyar-gazdasag/2026/10/hev-felujitas-mav-vasut-potlobuszok
- Google Maps / Street View / 3D Tiles: a szabályzat tiltja a tömeges letöltést, az offline használatot és a belőle készített vagy átrajzolt 3D-modellt (https://developers.google.com/maps/documentation/tile/policies). A projekt nem épít rá.
