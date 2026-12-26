// Szintetikus terhelés a méréshez (?synth=1): sűrű fák és részletes házak a vonal mentén, hogy a kész játék várható terhelése előre mérhető legyen.
import type { ChunkOutput, ChunkSpec } from '../core/types.ts';
import type { WorldContext } from '../world/context.ts';
import { MeshBuilder } from '../core/mesh.ts';
import { hash, rng } from '../core/rng.ts';
import { Matrix4, Quaternion, Vector3 } from 'three';

export function addSynthetic(out: ChunkOutput, spec: ChunkSpec, w: WorldContext, level: number): void {
  const b = new MeshBuilder(), r = rng(hash(spec.id.length * 7919 + Math.round(spec.ox * 13 + spec.oy * 7))), q = new Quaternion(), Y = new Vector3(0, 1, 0);
  if (spec.kind === 'area') {
    // ~60 000 fa a teljes vonalon: darabonként 550
    for (let i = 0; i < 550 * level; i++) { const x = spec.x0! + r() * spec.size!, y = spec.y0! + r() * spec.size!, p = w.track.out.project(x, y, 60); if (p && Math.abs(p.d - 2.2) < 9) continue; const s = 0.6 + r() * 0.8; b.inst('synth_fa', new Matrix4().compose(new Vector3(x - spec.ox, w.ground.heightAt(x, y) - spec.oh, -(y - spec.oy)), q.setFromAxisAngle(Y, r() * 6.28), new Vector3(s, s, s)), [0, 1e9], [0.8 + r() * 0.4, 0.8 + r() * 0.4, 0.8 + r() * 0.4]); }
    // házanként ablakkeretek: ~35 ezer háromszög darabonként a közeli sávban
    for (let i = 0; i < 26 * level; i++) { const x = spec.x0! + r() * spec.size!, y = spec.y0! + r() * spec.size!, p = w.track.out.project(x, y, 60); if (p && Math.abs(p.d - 2.2) < 22) continue; const g = w.ground.heightAt(x, y) - spec.oh; b.at(x - spec.ox, g, -(y - spec.oy), () => {
      b.color(0.7 + r() * 0.3, 0.65 + r() * 0.3, 0.6 + r() * 0.3).use('synth_fal', [0, 1e9], true).box(0, 0, 0, 12, 9, 10); b.use('synth_teto').box(0, 9, 0, 12.6, 0.3, 10.6);
      b.use('synth_keret', [0, 280], false); for (let k = 0; k < 9; k++) for (let e = 0; e < 3; e++) for (const z of [-5.05, 5.05]) { const X = -5.2 + k * 1.3, h = 1 + e * 2.8; b.box(X, h, z, 0.9, 0.08, 0.12).box(X, h + 1.4, z, 0.9, 0.08, 0.12).box(X - 0.45, h, z, 0.08, 1.4, 0.12).box(X + 0.45, h, z, 0.08, 1.4, 0.12); }
      b.use('synth_uveg', [0, 1e9], false); for (let k = 0; k < 9; k++) for (let e = 0; e < 3; e++) for (const z of [-5.02, 5.02]) b.box(-5.2 + k * 1.3, 1 + e * 2.8, z, 0.85, 1.4, 0.02, 'tbwe'); }, r() * 6.28); }
  }
  if (spec.kind === 'line') for (const t of [w.track.out, w.track.in]) {
    // aljak és sínleerősítés
    let s0 = w.track.fromKm(t.id, spec.km0!), s1 = w.track.fromKm(t.id, spec.km1!); if (s1 < s0) [s0, s1] = [s1, s0];
    for (let s = s0; s < s1; s += 0.6) b.inst('synth_alj', t.frame(s, 0, 0, spec.ox, spec.oy, spec.oh), [0, 420]);
    for (let s = s0; s < s1; s += 45) b.inst('synth_oszlop', t.frame(s, t.id === 'out' ? -2.9 : 2.9, 0, spec.ox, spec.oy, spec.oh), [0, 1800]);
    b.use('synth_vezetek', [0, 900], false); const wire: [number, number, number][] = []; for (let s = s0; s <= s1; s += 9) { const p = t.at(s); wire.push([p.x - spec.ox, p.h + 5.6 - spec.oh, -(p.y - spec.oy)]); } if (wire.length > 1) b.tube(wire, 0.006, 4, false);
  }
  const g = b.build(); out.meshes.push(...g.meshes); out.instances.push(...g.instances);
}
