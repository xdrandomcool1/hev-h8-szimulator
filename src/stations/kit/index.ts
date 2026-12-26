// Közös megálló-kit. A megálló-munkások innen importálnak. Leírás: docs/atadas/megallo_kit.md
export {
  PLATFORM_H, EDGE_CLEAR, PLATFORM_W, WHITE_W, YELLOW_W, YELLOW_INSET, TACTILE_W,
  SIGN_W, SIGN_H, SIGN_POLE_H, TT_W, TT_H, TT_POLE_H,
  GLASS_W, GLASS_D, GLASS_H, CANOPY_W, CANOPY_D, CANOPY_H,
  BENCH_W, BENCH_D, BENCH_H, BIN_R, BIN_H, RAIL_H, LAMP_H, LAMP_ARM, HEV_BLUE,
} from './dims.ts';
export { type KitPlace, kitPath, kitFrame, faceTrackYaw, place } from './frame.ts';
export { type KitSurface, type KitPlatformOpts, type KitStripOpts, kitPlatforms, kitPlatformStrip } from './platform.ts';
export { kitNameSign, kitTimetable, kitShelter, kitBench, kitBin, kitLamp, kitRailing, kitMidFence, type KitRailOpts } from './furniture.ts';
