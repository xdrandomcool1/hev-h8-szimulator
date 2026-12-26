import { Game } from './app/game.ts';

const game = new Game(document.getElementById('view') as HTMLCanvasElement, document.getElementById('ui')!);
game.start().catch((e) => { console.error(e); document.getElementById('ui')!.textContent = `Indítási hiba: ${e}`; });
