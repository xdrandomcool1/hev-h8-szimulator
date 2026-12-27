// Közúti jelzőlámpa-rendszer az OSM jelzőlámpás pontjain (A: hely). A program becslés (C): kétfázisú csomópontok, a főirány és a keresztirány felváltva.
// Egy csomópont = egy vezérlő (LightGroup): zöld → sárga → mindenki piros → piros-sárga → zöld. A gyalogos akkor kap zöldet, amikor az úton keresztben szabad.
// A vasúti átjáró melletti csomópont összehangolt: zárt sorompónál a vágányt keresztező irány piros, a vonallal párhuzamos szabad.
import { BufferAttribute, BufferGeometry, CircleGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { MeshBuilder } from '../../core/mesh.ts';
import { headingToRotY } from '../../core/coords.ts';
import type { TrackNetwork } from '../../core/track.ts';
import type { OsmFile } from '../../core/types.ts';
import type { RoadNet } from '../../world/layers/env/roadnet.ts';
import { getMaterial } from '../materials.ts';
import { HEV } from '../shared.ts';
import { shadowIn } from '../dynamic.ts';
import type { CrossGate, HeightFn, RoadGraph } from './cars.ts';

export type LightState = 'green' | 'yellow' | 'red' | 'redyellow';
export type WalkState = 'walk' | 'blink' | 'stop';
type Axis = 0 | 1;
/** zöldidő irányonként, sárga, mindenki piros, piros-sárga (s); a gyalogoszöld vége ennyivel előzi meg a járművekét */
export const PLAN = { green: [32, 18] as const, yellow: 3, clear: 2, ready: 2, walkEnd: 7, blink: 4 };
/** Egy csomópont vezérlője. */
export class LightGroup {
  axis: Axis = 0; step: 'green' | 'yellow' | 'clear' | 'ready' = 'green'; left: number; /** átjáró-csomópontok, és melyik irány keresztezi a vágányt */ rail: number[] = []; railAxis: Axis = 1; readonly x: number; readonly y: number; private held = false;
  constructor(x: number, y: number, seed = 0) { this.x = x; this.y = y; this.axis = seed % 3 === 0 ? 1 : 0; this.left = 4 + (seed % 25); }
  /** closed: a hozzá tartozó vasúti átjáró zárva van vagy zár */
  update(dt: number, closed = false): void {
    this.held = closed && this.rail.length > 0; const free: Axis = this.railAxis ? 0 : 1;
    if (this.held && this.axis === free && this.step === 'green') { this.left = Math.max(this.left, 4); return; } // a párhuzamos irány zöldje áll, amíg a sorompó le van engedve
    if (this.held && this.axis !== free && this.step === 'green') this.left = Math.min(this.left, 0.01); // a keresztező irány azonnal sárgára vált
    for (this.left -= dt; this.left <= 0; ) {
      if (this.step === 'green') { this.step = 'yellow'; this.left += PLAN.yellow; } else if (this.step === 'yellow') { this.step = 'clear'; this.left += PLAN.clear; } else if (this.step === 'clear') { this.axis = this.axis ? 0 : 1; this.step = 'ready'; this.left += PLAN.ready; } else { this.step = 'green'; this.left += PLAN.green[this.axis]; }
    }
  }
  state(a: Axis): LightState { return a !== this.axis ? 'red' : this.step === 'green' ? 'green' : this.step === 'yellow' ? 'yellow' : this.step === 'ready' ? 'redyellow' : 'red'; }
  /** a gyalogos az `a` irányú úton megy át: akkor szabad, amikor az az irány áll */
  walk(a: Axis): WalkState { if (a === this.axis || this.step !== 'green') return 'stop'; if (this.held) return this.left > 0 && this.axis !== this.railAxis ? 'walk' : 'stop'; const t = this.left - PLAN.walkEnd; return t > PLAN.blink ? 'walk' : t > 0 ? 'blink' : 'stop'; }
}
export interface LightStop { /** megállási vonal az úton */ s: number; /** melyik menetirányra szól */ dir: 1 | -1; axis: Axis; group: LightGroup }
/** heading: az érkező jármű vagy gyalogos haladási iránya, a lámpa vele szemben néz */
export interface Lamp { kind: 'post' | 'arm' | 'walk'; x: number; y: number; heading: number; axis: Axis; group: LightGroup }
export interface LightSystem { groups: LightGroup[]; lamps: Lamp[] }

/** Jelzőlámpás pontok csomópontokba gyűjtése, megállási vonalak az utakra, lámpák az út mellé és fölé. */
export function buildLights(osm: OsmFile, g: RoadGraph, roads: RoadNet, net?: TrackNetwork): LightSystem {
  const N = osm.nodes.filter((n) => n.t.highway === 'traffic_signals' || (n.t.highway === 'crossing' && n.t.crossing === 'traffic_signals')), used = new Set<number>(), groups: LightGroup[] = [], out: Lamp[] = [], hw = new Map(roads.roads.map((r) => [r.way.i, r.hw])), key = (x: number, y: number) => `${Math.round(x * 2)}|${Math.round(y * 2)}`;
  N.forEach((_, i0) => {
    if (used.has(i0)) return; const grp = [i0]; used.add(i0); for (let k = 0; k < grp.length; k++) N.forEach((n, i) => { if (!used.has(i) && Math.hypot(n.x - N[grp[k]].x, n.y - N[grp[k]].y) < 38) { used.add(i); grp.push(i); } });
    interface Pt { way: number; s: number; x: number; y: number; h: number; t: Record<string, string>; arms: number; cross: boolean }
    const pts: Pt[] = []; for (const i of grp) { const l = g.at.get(key(N[i].x, N[i].y)) ?? []; for (const e of l) { const w = g.ways[e.way], k = Math.max(1, w.cum.findIndex((c) => c >= e.s - 0.01)), a = w.pts[k - 1], b = w.pts[k]; pts.push({ ...e, x: N[i].x, y: N[i].y, h: Math.atan2(b.y - a.y, b.x - a.x), t: N[i].t, arms: l.length, cross: N[i].t.highway === 'crossing' }); } }
    if (!pts.length) return; const main = pts.reduce((a, b) => (g.ways[b.way].speed > g.ways[a.way].speed ? b : a)).h, cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length, G = new LightGroup(cx, cy, Math.abs(Math.round(cx * 0.37 + cy * 0.11))), axisOf = (h: number): Axis => (Math.abs(Math.cos(h - main)) > 0.6 ? 0 : 1), lone = pts.every((q) => Math.hypot(q.x - pts[0].x, q.y - pts[0].y) < 14 && q.cross); groups.push(G);
    // összehangolás a vasúti átjáróval
    for (const c of net?.crossings ?? []) if (c.kind === 'road' && Math.hypot(c.x - cx, c.y - cy) < 55) G.rail.push(c.node); if (G.rail.length) { const p = net!.out.project(cx, cy, 90); G.railAxis = p && Math.abs(Math.cos(net!.out.at(p.s).heading - main)) > 0.7 ? 1 : 0; }
    // megállási vonalak: irányonként a legkorábbi hely (a zebra előtt)
    const cand = new Map<string, { p: Pt; dir: 1 | -1; s: number }>();
    for (const p of pts) {
      const w = g.ways[p.way]; if (w.highway === 'service') continue; const d = p.t['traffic_signals:direction'], want: (1 | -1)[] = w.oneway || d === 'forward' ? [1] : d === 'backward' ? [-1] : [1, -1];
      for (const dir of want) { const ux = Math.cos(p.h) * dir, uy = Math.sin(p.h) * dir; if (!lone && (cx - p.x) * ux + (cy - p.y) * uy < -2.5) continue; /* a csomópontból kifelé nem szól lámpa */ const half = Math.max(2.6, hw.get(w.id) ?? 3), s = p.s - dir * (p.cross ? 3.6 : p.arms > 1 ? half + 3 : 1.5); if (s < 1 || s > w.length - 1) continue; const k = `${p.way}|${dir}|${lone ? Math.round(p.s / 40) : ''}`, had = cand.get(k); if (!had || (s - had.s) * dir < 0) cand.set(k, { p, dir, s }); }
    }
    for (const { p, dir, s } of cand.values()) {
      const w = g.ways[p.way], had = (w.stops ??= []); if (had.some((q) => q.dir === dir && Math.abs(q.s - s) < 22)) continue; const ux = Math.cos(p.h) * dir, uy = Math.sin(p.h) * dir, rx = uy, ry = -ux, half = Math.max(2.6, hw.get(w.id) ?? 3), axis = axisOf(p.h), at = (p.s - s) * dir - 0.9, x = p.x - ux * at + rx * (half + 0.75), y = p.y - uy * at + ry * (half + 0.75); had.push({ s, dir, axis, group: G });
      out.push({ kind: half > 4.4 || (w.lanes ?? 1) > 1 ? 'arm' : 'post', x, y, heading: Math.atan2(uy, ux), axis, group: G });
    }
    // gyalogoslámpák a zebrák két végén; egy zebrához egy pár akkor is, ha több útszakasz találkozik benne
    const seen = new Set<string>(); for (const p of pts) { if (!p.cross) continue; const k = key(p.x, p.y); if (seen.has(k)) continue; seen.add(k); const half = Math.max(2.4, hw.get(g.ways[p.way].id) ?? 3) + 0.7, rx = Math.sin(p.h), ry = -Math.cos(p.h); for (const sd of [1, -1] as const) out.push({ kind: 'walk', x: p.x + rx * half * sd + Math.cos(p.h) * 2.5, y: p.y + ry * half * sd + Math.sin(p.h) * 2.5, heading: Math.atan2(ry * sd, rx * sd), axis: axisOf(p.h), group: G }); }
  });
  // oszlop ne álljon úttesten vagy a vágány űrszelvényében: kifelé tolva keres helyet, ha nincs, elmarad
  const lamps = out.filter((q) => { const [ox, oy] = q.kind === 'walk' ? [Math.cos(q.heading), Math.sin(q.heading)] : [Math.sin(q.heading), -Math.cos(q.heading)]; for (let k = 0; k < 6 && roads.edge(q.x, q.y, 4) < 0.35; k++) { q.x += ox * 0.6; q.y += oy * 0.6; } return roads.edge(q.x, q.y, 4) > 0.1 && roads.track(q.x, q.y) > 2.4; });
  return { groups, lamps };
}

const DISC = 0.105, LENS: Record<Lamp['kind'], [x: number, y: number][]> = { post: [[0, 3.02], [0, 2.72], [0, 2.42]], arm: [[0, 3.02], [0, 2.72], [0, 2.42], [-4.1, 5.86], [-4.1, 5.56], [-4.1, 5.26]], walk: [[0, 2.52], [0, 2.24]] };
function body(kind: Lamp['kind']): BufferGeometry {
  const b = new MeshBuilder(); b.use('trk_steel').hex(0x8d8a82).box(0, -0.5, 0, 0.42, 0.56, 0.42); const L = LENS[kind], head = (x: number, y0: number, n: number, big: boolean) => { const h = n * 0.3 + 0.1; b.hex(0x15181a).box(x, y0 - 0.2, 0.12, big ? 0.34 : 0.3, h, 0.2); if (big) b.box(x, y0 - 0.3, 0.095, 0.52, h + 0.2, 0.012).hex(0xe8e6de).box(x, y0 - 0.32, 0.086, 0.56, h + 0.24, 0.008); };
  if (kind === 'arm') { b.hex(0x5d6466).cyl([0, -0.4, 0], [0, 5.7, 0], 0.095, 0.075, 12).cyl([0, 5.6, 0], [-4.4, 5.98, 0], 0.06, 0.045, 10); head(0, 2.42, 3, true); head(-4.1, 5.26, 3, true); } else { b.hex(0x5d6466).cyl([0, -0.4, 0], [0, kind === 'post' ? 3.35 : 2.75, 0], 0.055, 0.05, 10); head(0, L[L.length - 1][1], L.length, kind === 'post'); }
  for (const [x, y] of L) b.hex(0x0c0e0f).sweep([[-0.13, 0], [0.13, 0], [0.13, 0.012], [-0.13, 0.012]], [[x, y + 0.115, 0.38], [x, y + 0.125, 0.2]]); if (kind === 'walk') b.hex(0xe0b418).box(0, 1.05, 0.08, 0.1, 0.17, 0.08); // gyalogosnyomógomb
  const m = b.build().meshes[0], g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(m.position, 3)); g.setAttribute('normal', new BufferAttribute(m.normal, 3)); g.setAttribute('uv', new BufferAttribute(m.uv, 2)); g.setAttribute('color', new BufferAttribute(m.color!, 3, true)); g.setIndex(new BufferAttribute(m.index, 1)); return g;
}
type RGB = [number, number, number];
const RED: [RGB, RGB] = [[1.5, 0.035, 0.02], [0.06, 0.012, 0.01]], AMBER: [RGB, RGB] = [[1.5, 0.62, 0.03], [0.055, 0.035, 0.008]], GREEN: [RGB, RGB] = [[0.03, 1.25, 0.42], [0.008, 0.04, 0.02]];
const MAX = { post: 60, arm: 48, walk: 72 } as const, VIEW = 460, KINDS = ['post', 'arm', 'walk'] as const, _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _o = new Vector3(), _s = new Vector3(1, 1, 1), UP = new Vector3(0, 1, 0), _c = new Color();
/** A közeli lámpák képe (példányosított oszlopok és lencsék) és a vezérlők léptetése. */
export class TrafficLights {
  readonly group = new Group(); readonly sys: LightSystem; private h: HeightFn; private bodies = {} as Record<Lamp['kind'], InstancedMesh>; private lens: InstancedMesh; private near: { q: Lamp; h: number }[] = []; private at = { x: 1e9, y: 1e9 };
  constructor(sys: LightSystem, h: HeightFn) {
    this.sys = sys; this.h = h; for (const k of KINDS) { const q = (this.bodies[k] = new InstancedMesh(body(k), getMaterial('trk_steel'), MAX[k])); q.castShadow = q.receiveShadow = true; shadowIn(q, 1, 2); } this.lens = new InstancedMesh(new CircleGeometry(DISC, 18), new MeshBasicMaterial(), KINDS.reduce((a, k) => a + MAX[k] * LENS[k].length, 0));
    for (const q of [...KINDS.map((k) => this.bodies[k]), this.lens]) { q.instanceMatrix.setUsage(DynamicDrawUsage); q.frustumCulled = false; q.count = 0; this.group.add(q); } this.lens.setColorAt(0, _c.set(0));
  }
  /** a vezérlők a játékidővel lépnek; gates: a vasúti átjárók állapota */
  step(dt: number, gates: CrossGate[]): void { if (dt <= 0) return; for (const g of this.sys.groups) g.update(dt, g.rail.length > 0 && gates.some((q) => q.closed && g.rail.includes(q.node))); }
  draw(x: number, y: number, time: number, ox: number, oh: number, oz: number): void {
    if (Math.hypot(x - this.at.x, y - this.at.y) > 40) { this.at = { x, y }; const n = { post: 0, arm: 0, walk: 0 }; this.near = this.sys.lamps.map((q) => ({ q, d: Math.hypot(q.x - x, q.y - y) })).filter((q) => q.d < (q.q.kind === 'walk' ? VIEW * 0.45 : VIEW)).sort((a, b) => a.d - b.d).filter(({ q }) => n[q.kind]++ < MAX[q.kind]).map(({ q }) => ({ q, h: this.h(q.x, q.y) })); }
    const n = { post: 0, arm: 0, walk: 0 }, blink = time % 1 < 0.5, night = Math.min(1, HEV.hevNight.value); let l = 0;
    for (const { q, h } of this.near) {
      _q.setFromAxisAngle(UP, headingToRotY(q.heading)); _p.set(q.x - ox, h - oh, -q.y - oz); this.bodies[q.kind].setMatrixAt(n[q.kind]++, _m.compose(_p, _q, _s)); let on: boolean[];
      if (q.kind === 'walk') { const w = q.group.walk(q.axis); on = [w === 'stop', w === 'walk' || (w === 'blink' && blink)]; } else { const s = q.group.state(q.axis); on = [s === 'red' || s === 'redyellow', s === 'yellow' || s === 'redyellow', s === 'green']; }
      LENS[q.kind].forEach(([X, Y], k) => { _o.set(X, Y, 0.226).applyQuaternion(_q).add(_p); this.lens.setMatrixAt(l, _m.compose(_o, _q, _s)); const i = k % on.length, c = (on.length === 2 ? [RED, GREEN] : [RED, AMBER, GREEN])[i][on[i] ? 0 : 1]; const e = on[i] ? 1 - 0.8 * night : 1 - 0.985 * night; this.lens.setColorAt(l++, _c.setRGB(c[0] * e, c[1] * e, c[2] * e)); }); // éjjel a kép expozíciója nagyobb: az égő lencse ne fehéredjen ki, a sötét ne látsszon égőnek
    }
    for (const k of KINDS) { this.bodies[k].count = n[k]; this.bodies[k].visible = n[k] > 0; this.bodies[k].instanceMatrix.needsUpdate = true; } this.lens.count = l; this.lens.visible = l > 0; this.lens.instanceMatrix.needsUpdate = this.lens.instanceColor!.needsUpdate = true;
  }
}
