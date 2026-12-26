// Példányosítható gyalogos- és autógeometria. Origó a talajon, Y fel, −Z előre. Méretek: C (fotóarány / szokásos felnőtt, személyautó).
import { BufferAttribute, BufferGeometry } from 'three';
import { MeshBuilder } from '../../core/mesh.ts';

function geo(mat: string, f: (b: MeshBuilder) => void): BufferGeometry {
  const b = new MeshBuilder(); b.use(mat); f(b); const m = b.build().meshes[0], g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.position, 3)); g.setAttribute('normal', new BufferAttribute(m.normal, 3));
  g.setAttribute('uv', new BufferAttribute(m.uv, 2)); g.setAttribute('color', new BufferAttribute(m.color!, 3, true));
  g.setIndex(new BufferAttribute(m.index, 1)); g.computeBoundingSphere(); return g;
}

/** ~1,70 m magas gyalogos: láb, törzs, fej, két kar. */
export function personGeometry(): BufferGeometry {
  return geo('life_person', (b) => {
    b.hex(0x2a2e38).box(-0.08, 0, 0, 0.12, 0.82, 0.16).box(0.08, 0, 0, 0.12, 0.82, 0.16);
    b.hex(0xf2f0ea).box(0, 0.82, 0, 0.36, 0.52, 0.22);
    b.hex(0xc4a07a).box(0, 1.34, 0, 0.20, 0.22, 0.20);
    b.hex(0xf2f0ea).box(-0.24, 0.88, 0, 0.10, 0.46, 0.10).box(0.24, 0.88, 0, 0.10, 0.46, 0.10);
    b.hex(0x1a1c20).box(-0.08, 0, 0.02, 0.13, 0.07, 0.22).box(0.08, 0, 0.02, 0.13, 0.07, 0.22);
  });
}

/** Személyautó, kb. 4,2 × 1,76 × 1,45 m. Karosszéria fehér csúcs, példányszínnel színezve. Helyi −Z az eleje. */
export function carGeometry(): BufferGeometry {
  return geo('life_car', (b) => {
    b.hex(0xf2f2f0).box(0, 0.32, 0.05, 1.72, 0.52, 4.05, 'b');
    b.hex(0xe4eaee).box(0, 0.84, 0.22, 1.58, 0.50, 2.15, 'b');
    b.hex(0x1c242a).box(0, 0.92, -0.88, 1.46, 0.34, 0.06).box(0, 0.92, 1.28, 1.46, 0.34, 0.06);
    b.hex(0x1c242a).box(-0.80, 0.92, 0.22, 0.05, 0.32, 1.95).box(0.80, 0.92, 0.22, 0.05, 0.32, 1.95);
    b.hex(0x1a1c1e);
    for (const z of [-1.28, 1.32]) for (const s of [-1, 1]) b.cyl([s * 0.78, 0.31, z], [s * 0.92, 0.31, z], 0.31, 0.31, 8, true);
    b.hex(0xf0e6c0).box(-0.58, 0.50, -2.00, 0.28, 0.12, 0.05).box(0.58, 0.50, -2.00, 0.28, 0.12, 0.05);
    b.hex(0x8a1814).box(-0.58, 0.52, 2.08, 0.26, 0.12, 0.05).box(0.58, 0.52, 2.08, 0.26, 0.12, 0.05);
  });
}

export function triangleCount(g: BufferGeometry): number {
  const idx = g.getIndex(); return idx ? idx.count / 3 : g.getAttribute('position').count / 3;
}
