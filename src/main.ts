import { Game } from './app/game.ts';

const ui = document.getElementById('ui')!, canvas = document.getElementById('view') as HTMLCanvasElement, game = new Game(canvas, ui);
/** előre ellenőrizve, hogy a hiba oka érthető legyen, ne egy fekete képernyő */
const webgl2 = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
const fail = (e: unknown): void => { console.error(e); game.ui.fatal('Indítási hiba', webgl2 ? `A játék nem tudott elindulni. Próbáld újra; ha megismétlődik, ez a hibaüzenet segít: ${e instanceof Error ? e.message : String(e)}` : 'A játékhoz WebGL 2 kell, ez a böngésző vagy videokártya nem támogatja. Frissítsd a böngészőt, és kapcsold be a hardveres gyorsítást.'); };
if (webgl2) game.start().catch(fail); else fail(new Error('Nincs WebGL 2'));
