# Munkarend a subagenteknek

Olvasd el sorrendben: `reference/ADATLAP.md`, `docs/ARCHITEKTURA.md`, ez a fájl, majd `PROMPT.md`-ből a „Pontossági szabály” és a „Teljesítmény” rész.

1. **Csak a megbízásban felsorolt fájljaidat írd.** Ha a szerződésen (types, contract, context, layers, game) változtatni kellene, ne nyúlj hozzá: a zárójelentésben kérd, addig kerüld meg.
2. Többen dolgoznak egyszerre ugyanabban a mappában. A fájljaid minden mentés után maradjanak futtatható állapotban. Más fájljának átmeneti hibáját ne javítsd; ha akadályoz, várj egy percet, próbáld újra.
3. **Ne commitolj, ne válts ágat, ne futtass `git stash/checkout/reset`-et.** Ne indíts további subagentet. Csomagot csak akkor telepíts, ha a megbízás engedi.
4. Képernyőkép: `npm run -s shot -- out/<neved>/spec.json out/<neved>` (leírás a `tools/shot.ts` elején). Egyszerre két böngésző futhat, a többi sorban áll: egy futásban több képet kérj. A képeket **nézd is meg** (Read), és vesd össze a referenciafotóval; ha eltér, javítsd. A kész állapothoz legalább három javítókör kell, nem egy.
5. GPU-mérés csak `npm run bench`-csel (az kizárólagos zárat vesz fel), és csak annak, akinek a megbízása ezt írja.
6. Ideiglenes fájl: `out/<neved>/`. A referenciafotókat kicsinyítve nézd (`node -e` + `sharp`, max. 1400 px).
7. Google Maps / Street View / 3D Tiles tilos, forrásnak sem. Fizetős szolgáltatás tilos. Internetről letölteni csak a megbízásban engedettet szabad.
8. Amit nem tudsz adatból vagy fotóból, becsüld hihetően, és jelöld C-vel. Tényként ne állítsd.
9. Teljesítmény: az egész játék ≤ 3 M háromszög és ≤ 300 rajzolási hívás képkockánként. A saját rétegedre kapott keretet tartsd, a távoli részletet láthatósági sávval vágd le. Textúra legfeljebb 2048², `public/tex/<terület>/`, WebP vagy PNG.
10. `npx tsc --noEmit` a te fájljaidra hibátlan, `npx vitest run` a területeden zöld.

**Zárójelentés** (tömören, magyarul): mi készült el és melyik fájlban; mit mértél vagy néztél meg (képek útvonala); PONTOSSAG-sorok táblázatban (`| elem | A/B/C | forrás |`); fotó-kívánságlista; mi hiányzik vagy maradt gyenge; szerződésmódosítási kérések.
