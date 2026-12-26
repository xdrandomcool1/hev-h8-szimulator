// Vezetőfülke belseje a kezelőszervekkel. ALAPVÁLTOZAT, gazdája a fülke-munkás. Az interfész (CabView) marad.
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D, type Ray } from 'three';
import type { Controls, ControlId, Indicators } from '../sim/contract.ts';
import { CAB, MXA } from '../vehicle/dims.ts';

export async function loadCabAssets(): Promise<void> { /* GLB-betöltés helye */ }

export class CabView {
  /** a vezető kocsi keretében (dims.ts), a TrainView.leadCar gyereke lesz */
  readonly root = new Group();
  constructor(_controls: Controls) {
    const desk = new Mesh(new BoxGeometry(MXA.width - 0.2, 0.1, 0.6), new MeshStandardMaterial({ color: 0x1470c8, roughness: 0.45 })); desk.position.set(0, 1.6, CAB.frontZ + 0.45); this.root.add(desk);
  }
  /** műszerek, lámpák, karok a pillanatnyi állapot szerint */
  update(_ind: Indicators, _dt: number): void {}
  /** Egérrel eltalált kezelőszerv (világkoordinátás sugár), vagy null. */
  pick(_ray: Ray): { id: ControlId; object: Object3D; label: string } | null { return null; }
  setVisible(v: boolean): void { this.root.visible = v; }
}
