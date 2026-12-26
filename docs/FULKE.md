# Vezetőfülke

Forrás: `reference/photos/41_mxa_cab` 2023-as (H8) és 2011-es (Csepel) képe; a méretek kamera-visszafejtésből. Szintek: A mért/hivatalos, B fotóról, C becslés.

## Egérkezelés (`src/cab/cab.ts`)
- `pick(ray)` → `{ id, object, label }` vagy `null`; `hover(ray | null)` ugyanaz, de ki is emeli, és ad `state` (állás neve) és `anchor` (felirat helye, three-világ) értéket.
- `click(id, button)`: bal gomb előre léptet, jobb (2) vissza; a rugós gombok lenyomva maradnak a `release(id?)` hívásig.
- `drag(id, dx, dy)`: képpontban. Lefelé húzva fékez a Knorr és a villamos fékkar, felfelé nő a villa.
- `highlight(id | null)`, `setRain(0..1)`, `eye` (ajánlott szemhely), `shadows`, `mirrors` (kikapcsolható).

## Kezelőszervek
| Azonosító | Hol van, mi mozog | Forrás |
|---|---|---|
| villamosfek | középen, elefántcsontszínű ívelt kar | alak és hely B, szerep és szögek C |
| villa | középen, sárgaréz körív, elforduló talp | felirat B, kiosztás C |
| menetgomb | a villa tengelyén, gombafej | hely B, szerep C |
| knorr | jobbra, fekete fogantyú | B, állásszögek C |
| kurt | bal pult, elefántcsont gomb „Síp” | B/C |
| hangos | bal pult, „Hangosítás” KK | B/C |
| kompresszor | bal pult, segéd-kompresszor KK | B |
| futes, ablaktorlo | bal pult, KK | hely B, szerep C |
| ajto_zar | bal pult, piros nyomógomb | hely B, szerep C |
| utasterfeny, fulkefeny, muszerfeny, aramszedo, foaramkor, rogzitofek | bal pult, hat billenő | hely B, szerep és felirat C |
| ajto_bal, ajto_jobb | jobb pult 6–7. billenő, „Oldás bal / jobb” | B |
| fenyszoro | jobb pult 9. billenő | B, a három állás C |
| zarofeny, szellozo | jobb pult 1. és 3. billenő | C |
| csengo, homokolo, eberseg | gomb a mikrofon alatt, a fedél szélén, piros kezelő | hely részben B, szerep C |
| rolo | a szélvédő előtti vászon | B |

Díszlet: Feszültség relé, Léptető jelfogó, Kompresszor, Fűtés II., nagy KK, kis KK, Szükségüzem, Vészmegvilágítás, Menetrendtábla, a 4. és 10. billenő, rádió, piros csap.

## Műszerek
Jobb pult: motoráram, vonalfeszültség, főlégtartály, fővezeték (az utóbbi kettő felirata B, a többi C). Bal pult: fékáram, fokozat, motoráram (C). Kör manométer: fékhenger (C). Digitális kijelző: sebesség, óra, korlát (C). Az utastájékoztató LCD-je a `display` és `nextStop` szöveget írja.

## Működés és költség
- 5 rajzolási hívás, ~52 ezer háromszög. Textúra becsülve ~45 MB mipmapokkal és árnyéktérképpel együtt.
- Fény: sütött fénytérkép (égbolt, fülkelámpa, műszerfény) + saját 1536²-es napárnyék, amely csak a napirány vagy egy kar mozgásakor frissül (+2 hívás). A játékban nincs félgömb-lámpa: az eget a CabView a Napból állítja, a shader ambient kitöltése az árnyékos pultot, Knorrt és széket a fotókhoz közelíti.
- Tükör: a shader számolja (saját kocsioldal, sínek, ég), nincs második renderelés. Peront, állomást, más vonatot NEM mutat.
- Eső: `setRain()`; cseppek és a törlő tisztított íve.

A modell újraépítése és a hátralévő munka: `docs/atadas/fulke.md`. Az ajtófülke oldallapjai befelé néznek; a vezetőülés magas támlás, a 2023-as fotó felé fordítva (C).
