// Egyenként azonosított házak a vonal mentén. Hely és alaprajz: A (OSM). Szintszám, tetőforma, fal- és tetőszín: B — a 2018. októberi végigutazós
// fülkevideóból (YouTube, tyyzOQkCWls): a képkocka helye a megállók közti menetidőből, a ház a látószögéből és az OSM-alaprajzból azonosítva.
// A hely ±15 m-t tévedhet, ezért sűrű házsorban a szomszédos ház is lehet a valódi. 2018 óta változhatott.
import type { TexName } from './tex.ts';

export interface HouseNote { name?: string; lv?: number; fh?: number; roof?: 'gable' | 'hip' | 'flat'; pitch?: number; tex?: TexName; /** tetőszín, falszín */ rh?: number; wall?: number; /** az utcafront földszintje */ gf?: TexName; /** ablaktípus */ win?: TexName }
const RED = 0x7f3a2e, BROWN = 0x5c4034, ORANGE = 0xa85c3c, SLATE = 0x4a4e52, GREY = 0x8c8a84, WHITE = 0xeeece6, CREAM = 0xe9dcbc;
export const HOUSES: Record<number, HouseNote> = {
  // Kerepesi út, Rákosfalva – Nagyicce
  699797417: { lv: 3, roof: 'gable', pitch: 0.9, tex: 'seam', rh: 0x1c222b, wall: 0x232c38, win: 'curtain' }, 550348994: { lv: 2, roof: 'hip', rh: BROWN, wall: WHITE },
  // Nagyicce – Sashalom, jobb oldal
  360477761: { lv: 1, fh: 3.8, roof: 'flat', wall: 0xb9502e, gf: 'shop' }, 360477763: { lv: 1, fh: 3.8, roof: 'flat', wall: 0xb9502e, gf: 'shop' }, 550348965: { lv: 1, fh: 3.7, roof: 'hip', pitch: 0.75, tex: 'slate', rh: GREY, wall: 0xdccb95, gf: 'shop' },
  550348963: { lv: 2, fh: 3.2, roof: 'flat', wall: 0x9b9c9c, win: 'win3' }, 550348962: { lv: 1, roof: 'gable', rh: 0x5a2f28, wall: 0x9a7a62 }, 550348960: { lv: 1, roof: 'gable', rh: 0x5a2f28, wall: 0xb09a80 },
  1327570311: { lv: 1, roof: 'gable', rh: SLATE, wall: WHITE }, 1327570312: { lv: 1, fh: 3.5, roof: 'gable', pitch: 0.5, tex: 'corr', rh: 0x4c9a74, wall: 0x2f86c4, gf: 'shop' },
  918602094: { lv: 1, fh: 3.6, roof: 'hip', rh: 0x9a5248, wall: WHITE, gf: 'shop' }, 918602098: { lv: 2, roof: 'gable', pitch: 1.15, rh: 0x5e2a28, wall: 0xc4c1bb, win: 'winOld' }, 918602099: { lv: 1, roof: 'gable', pitch: 1, rh: BROWN, wall: CREAM },
  918602097: { lv: 2, roof: 'hip', pitch: 0.8, rh: BROWN, wall: 0xd9c08a, win: 'winOld' }, 918602120: { lv: 2, roof: 'hip', tex: 'slate', rh: GREY, wall: 0xd6d6d2 }, 918602119: { lv: 2, roof: 'hip', tex: 'slate', rh: GREY, wall: 0xd6d6d2 },
  918602103: { lv: 1, roof: 'hip', pitch: 0.75, rh: 0x5f2822, wall: 0x7f2d27 }, 918602118: { lv: 1, roof: 'gable', rh: BROWN, wall: WHITE, gf: 'shop' }, 918602102: { lv: 1, roof: 'hip', rh: RED, wall: 0xb9b2a6, gf: 'shop' }, 918602116: { lv: 1, roof: 'hip', rh: RED, wall: 0xb9b2a6, gf: 'shop' },
  362724246: { lv: 1, fh: 3.6, roof: 'hip', pitch: 0.55, rh: ORANGE, wall: 0xc3bbad, gf: 'shop' }, 362724248: { lv: 1, fh: 3.4, roof: 'gable', tex: 'slate', rh: SLATE, wall: 0x2d4468, gf: 'shop' },
  // Nagyicce – Sashalom, bal oldal
  1102660988: { lv: 2, roof: 'hip', pitch: 0.7, rh: RED, wall: CREAM }, 918602088: { lv: 1, fh: 3.4, roof: 'gable', pitch: 0.85, rh: GREY, tex: 'slate', wall: WHITE }, 918602087: { lv: 2, roof: 'gable', pitch: 0.5, rh: SLATE, wall: 0xe4e4df, win: 'win2' }, 771599061: { lv: 1, roof: 'gable', rh: ORANGE, wall: 0xe2d2b0 },
  // Sashalom – Mátyásföld, repülőtér
  1327616167: { lv: 1, fh: 3.3, roof: 'gable', pitch: 0.8, rh: ORANGE, wall: WHITE }, 1327616142: { lv: 1, roof: 'gable', rh: ORANGE, wall: 0xc98d3e }, 771644602: { lv: 1, fh: 3.6, roof: 'gable', rh: RED, wall: 0xc9934c }, 771644603: { lv: 1, roof: 'hip', rh: BROWN, wall: 0xe0d6c4 },
  203129413: { lv: 1, fh: 3.5, roof: 'hip', rh: BROWN, wall: WHITE, gf: 'shop' }, 1168469455: { lv: 2, roof: 'gable', pitch: 1, rh: SLATE, tex: 'slate', wall: WHITE }, 203129405: { lv: 1, fh: 3.8, roof: 'hip', rh: BROWN, wall: 0xdedad2, gf: 'shop' }, 203129411: { lv: 1, roof: 'gable', rh: BROWN, wall: CREAM },
  1169129984: { lv: 1, fh: 3.4, roof: 'gable', pitch: 0.95, rh: GREY, tex: 'slate', wall: 0xf2f1ed }, 1169129982: { lv: 1, fh: 3.4, roof: 'gable', pitch: 0.95, rh: GREY, tex: 'slate', wall: 0xf2f1ed }, 1169129980: { lv: 1, roof: 'hip', rh: BROWN, wall: CREAM },
  536476645: { lv: 1, roof: 'gable', pitch: 1, rh: 0xa04a4a, wall: 0xc98c8a }, 536476653: { lv: 2, roof: 'gable', rh: ORANGE, wall: 0xd99c4a }, 1169129939: { lv: 1, fh: 3.6, roof: 'gable', rh: RED, wall: WHITE, win: 'plaster' }, 203401400: { lv: 1, roof: 'gable', rh: RED, wall: WHITE },
  543328940: { lv: 2, roof: 'gable', pitch: 0.5, rh: SLATE, wall: WHITE }, 203401411: { lv: 2, roof: 'gable', pitch: 0.9, rh: BROWN, wall: 0xa7604a, gf: 'shop' }, 203401397: { lv: 1, fh: 3.6, roof: 'gable', pitch: 0.9, rh: GREY, tex: 'slate', wall: WHITE },
  203401412: { lv: 2, roof: 'gable', pitch: 0.7, rh: RED, wall: WHITE, gf: 'shop' }, 543581351: { lv: 1, roof: 'hip', pitch: 0.7, rh: RED, wall: CREAM }, 174818599: { lv: 2, fh: 3.4, roof: 'flat', wall: 0xdfe5ec, gf: 'shop', win: 'ribbon' },
  // Mátyásföld
  1171321604: { lv: 1, roof: 'hip', rh: RED, wall: WHITE }, 203251072: { lv: 2, roof: 'gable', rh: BROWN, wall: WHITE }, 203247212: { lv: 1, fh: 4, roof: 'gable', pitch: 0.8, rh: RED, wall: 0xf2f1ec, gf: 'shop' }, 203247218: { lv: 2, fh: 3.5, roof: 'gable', pitch: 1.05, rh: RED, wall: 0xf4f2ec, gf: 'shop', win: 'winOld' }, 1092359630: { lv: 2, roof: 'hip', rh: ORANGE, wall: WHITE },
  1175920900: { lv: 2, roof: 'gable', pitch: 0.8, rh: 0x8f2f2b, wall: WHITE }, 1175920879: { lv: 1, roof: 'hip', rh: ORANGE, wall: 0xcf8a62 }, 1175920874: { lv: 1, roof: 'gable', rh: ORANGE, wall: CREAM }, 1175920878: { lv: 1, roof: 'hip', rh: RED, wall: CREAM }, 1175920875: { lv: 2, roof: 'gable', pitch: 0.8, rh: BROWN, wall: 0xf0eee8 },
  // Cinkota: Ostoros út sarka
  206467747: { lv: 2, fh: 3.5, roof: 'hip', pitch: 0.7, rh: ORANGE, wall: 0xe6c9a4, gf: 'shop', win: 'winOld' }, 799023731: { lv: 1, roof: 'gable', rh: 0x6a2f28, wall: 0x7d4038 }, 799023730: { lv: 1, roof: 'gable', rh: 0x6a2f28, wall: 0x7d4038 },
  // Kistarcsa, Zsófialiget
  688696188: { lv: 1, fh: 3, roof: 'flat', wall: 0xb8577a }, 688696184: { name: 'Pavilon a peronnál', lv: 1, fh: 3.3, roof: 'hip', pitch: 0.75, rh: ORANGE, wall: 0xb9452c, win: 'curtain', gf: 'curtain' }, 1489153860: { lv: 1, fh: 3.1, roof: 'gable', pitch: 1.05, rh: 0x54302a, wall: 0xe0cda4 }, 458158815: { lv: 2, roof: 'hip', rh: RED, wall: 0xd9cdb6, gf: 'shop' },
  // Mogyoród, jobb oldali domb
  1367142513: { lv: 1, roof: 'gable', pitch: 0.85, rh: 0x9a4a34, wall: 0xc26e4c }, 1367142545: { lv: 1, roof: 'gable', pitch: 0.95, rh: 0x9a4a34, wall: 0xe4c79a }, 1367142546: { lv: 1, roof: 'gable', pitch: 0.95, rh: 0x8a4634, wall: 0xe4c79a },
  // Gödöllő
  226399594: { name: 'Egykori fogadó', lv: 2, fh: 4, roof: 'gable', pitch: 0.8, rh: BROWN, wall: 0xe6ca84, win: 'winOld' }, 226399962: { name: 'Várkapitányi Lak', lv: 2, fh: 3.6, roof: 'hip', pitch: 0.85, rh: 0xa9583a, wall: 0xf1efe8, win: 'winOld' }, 284047376: { lv: 3, fh: 3.5, roof: 'hip', pitch: 0.55, rh: BROWN, wall: 0xffffff, win: 'brickWin' },
};
