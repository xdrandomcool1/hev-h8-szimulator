// Szerelvény megjelenítése. ALAPVÁLTOZAT (dobozok), gazdája a jármű-munkás. Az interfész (TrainView) marad.
import { BoxGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import type { TrainPose } from '../core/types.ts';
import type { TrackNetwork, TrackPath } from '../core/track.ts';
import { CONSIST, MXA } from './dims.ts';

export async function loadTrainAssets(): Promise<void> { /* GLB-betöltés helye */ }

export class TrainView {
  /** a világgyökér gyereke, abszolút világkoordinátákkal */
  readonly root = new Group();
  /** a vezető kocsi kerete (menetirány szerinti első M kocsi), ehhez kapcsolódik a fülke és a kamera */
  readonly leadCar: Object3D; readonly cars: Object3D[] = [];
  private net: TrackNetwork;
  constructor(net: TrackNetwork, pose: TrainPose) {
    this.net = net;
    const mat = new MeshStandardMaterial({ color: pose.spec.livery === 'dark' ? 0x0d5c3a : 0x0f7f6c, roughness: 0.5 });
    for (let u = 0; u < pose.spec.units; u++) for (let i = 0; i < CONSIST.length; i++) {
      const g = new Group(); g.matrixAutoUpdate = false; const m = new Mesh(new BoxGeometry(MXA.width, MXA.height - 0.5, MXA.carLength - 0.4).translate(0, 0.5 + (MXA.height - 0.5) / 2, 0), mat); m.castShadow = true; m.receiveShadow = true; g.add(m); this.cars.push(g); this.root.add(g);
    }
    this.leadCar = this.cars[0];
    this.update(pose, 0);
  }
  /** fülkenézetben a vezető kocsi külső homlokrésze rejtve van */
  setCabView(on: boolean): void { this.leadCar.children[0].visible = !on; }
  update(p: TrainPose, _dt: number): void {
    const path = this.net.path(p.track);
    for (let i = 0; i < this.cars.length; i++) {
      const c = p.s - p.dir * (i + 0.5) * MXA.carLength, rev = CONSIST[i % CONSIST.length].reversed;
      carMatrix(path, c, p.dir, rev, this.cars[i].matrix); this.cars[i].matrixWorldNeedsUpdate = true;
    }
  }
  dispose(): void { this.root.removeFromParent(); }
}
/** Kocsi helyzete a két forgócsap alapján (húr a pályán). */
export function carMatrix(path: TrackPath, sCentre: number, dir: 1 | -1, reversed: boolean, m: Matrix4): Matrix4 {
  const h = MXA.bogieDistance / 2, f = dir * (reversed ? -1 : 1);
  const a = path.at(sCentre + f * h), ax = a.x, ay = a.y, ah = a.h, ac = a.cant, b = path.at(sCentre - f * h);
  const dx = ax - b.x, dy = ay - b.y, dh = ah - b.h, L = Math.hypot(dx, dy, dh), hx = dx / L, hy = dy / L, hh = dh / L, l2 = Math.hypot(hx, hy);
  // előre = (hx, hh, -hy); jobbra vízszintes; túlemelés a jobbra-tengely dőléseként
  const roll = -((ac + b.cant) / 2 / MXA.gauge) * f, cr = Math.cos(roll), sr = Math.sin(roll);
  const rx = hy / l2, rz = hx / l2, ux = -hh * hx / l2, uy = l2, uz = hh * hy / l2;
  const Rx = rx * cr - ux * sr, Ry = -uy * sr, Rz = rz * cr - uz * sr, Ux = ux * cr + rx * sr, Uy = uy * cr, Uz = uz * cr + rz * sr;
  return m.set(Rx, Ux, -hx, (ax + b.x) / 2, Ry, Uy, -hh, (ah + b.h) / 2, Rz, Uz, hy, -(ay + b.y) / 2, 0, 0, 0, 1);
}
