// Képernyőkép-specifikációk a fülkéhez: node tools/cab/specs.mjs → out/fulke/{foto,vezet}.json
import fs from 'node:fs';
const cams = JSON.parse(fs.readFileSync('tools/cab/cams.json', 'utf8'));
export const camEval = (c) => `(()=>{const g=window.__hev.game,c=${JSON.stringify(c)},M4=g.view.camera.matrix.constructor,L=new M4().set(c.rot[0][0],c.rot[0][1],c.rot[0][2],c.pos[0],c.rot[1][0],c.rot[1][1],c.rot[1][2],c.pos[1],c.rot[2][0],c.rot[2][1],c.rot[2][2],c.pos[2],0,0,0,1);g.mode='cab';g.placeCamera=()=>{const W=new M4().multiplyMatrices(g.train.leadCar.matrix,L),cam=g.view.camera;g.cab.setVisible(true);g.train.setCabView(true);const s=cam.scale.clone();W.decompose(g.view.eye,cam.quaternion,s);if(cam.fov!==c.fov){cam.fov=c.fov;cam.updateProjectionMatrix()}}})()`;
const set = (o) => `;(()=>{const c=window.__hev.game.sim.controls;${Object.entries(o).map(([k, v]) => `c.set('${k}',${v})`).join(';')}; for(let i=0;i<40;i++) window.__hev.game.cab.update(window.__hev.game.sim.indicators,.1)})()`;
const ind = (o) => `;Object.assign(window.__hev.game.sim.indicators,${JSON.stringify(o)})`;
const lamps = (o) => `;Object.assign(window.__hev.game.sim.indicators.lamps,${JSON.stringify(o)})`;
const S = 15500;
fs.writeFileSync('out/fulke/foto23.json', JSON.stringify([{ name: 'm23', s: S, time: 11, eval: camEval(cams.p23) + set({ rolo: 2, kompresszor: 1, ablaktorlo: 1, hangos: 1 }) }]));
fs.writeFileSync('out/fulke/foto11.json', JSON.stringify([{ name: 'm11', s: S, time: 14, eval: camEval(cams.p11) + set({ rolo: 0 }) + lamps({ ajto_nyitva_jobb: true }) }]));
const eye = (yaw, pitch, fov = 62) => { const y = yaw * Math.PI / 180, p = pitch * Math.PI / 180, cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p); return { pos: [0, 2.1, -7.85], fov, rot: [[cy, -sy * sp, -sy * cp].map((v, i) => i === 1 ? sy * -sp * -1 * -1 : v), [0, cp, -sp], [sy, cy * sp, cy * cp]] }; };
// yaw: + jobbra, pitch: + fel
const look = (yaw, pitch, fov = 62, pos = [0, 2.1, -7.85]) => { const y = yaw * Math.PI / 180, p = pitch * Math.PI / 180, cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p); return { pos, fov, rot: [[cy, -sy * sp, -sy * cp], [0, cp, -sp], [sy, cy * sp, cy * cp]].map((r, i) => i === 0 ? [cy, sy * sp * -1, -sy * cp] : r) }; };
const dr = { speedKmh: 47, speedLimitKmh: 60, motorCurrent: 210, lineVoltage: 1080, mainReservoir: 8, brakePipe: 5, brakeCylinder: 0.0, notch: 13, clock: '14:07', display: 'Gödöllő', nextStop: 'Mogyoród' };
const drive = set({ villa: 7, menetgomb: 1 }) + ind(dr) + lamps({ ajto_zarva: true }) + set({});
fs.writeFileSync('out/fulke/vezet.json', JSON.stringify([
  { name: 'v_elore', s: S, time: 14, eval: camEval(look(0, -6)) + drive }, { name: 'v_pult', s: S, time: 14, eval: camEval(look(0, -34)) + drive }, { name: 'v_bal', s: S, time: 14, eval: camEval(look(-52, -28)) + drive }, { name: 'v_jobb', s: S, time: 14, eval: camEval(look(52, -24)) + drive },
  { name: 'v_hatra', s: S, time: 14, eval: camEval(look(200, -14, 75, [0.1, 2.0, -8.5])) + drive }, { name: 'v_ej', s: S, time: 22, eval: camEval(look(0, -20)) + drive },
]));
