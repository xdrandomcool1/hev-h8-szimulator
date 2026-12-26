// Valódi H8 szimuláció: fizika, vezetés, automata, forgalom, sorompó. three nélkül, Node-ban is fut.
import type { TrackNetwork, TrackPath, TrackPoint } from '../core/track.ts';
import type { StationData, TrainPose } from '../core/types.ts';
import { clamp } from '../core/coords.ts';
import { Controls, type Indicators, type LampId, type SimEvent, type Simulation, type StartOptions } from './contract.ts';
import { adhesionMu, airBrakeForce, consistMass, electricBrakeForce, parkingForce, resistN, tractForceN, VMAX } from './physics.ts';
import { createAir, stepAir } from './pneumatics.ts';
import { canStart, createDrive, stepDrive } from './drive.ts';
import { nearStop, platformSide } from './doors.ts';
import { createAuto, driveAuto, type AutoState } from './autopilot.ts';
import { activeTraffic, fillH8Names, parseTimetable, pickPlayerTrip, type Trip } from './traffic.ts';
import { buildCrossings, crossingState, stepCrossings, type CrossingRuntime } from './crossings.ts';

export interface SimWorld { net: TrackNetwork; stations: StationData[]; timetable: unknown }

const LAMPS: LampId[] = ['ajto_nyitva_bal', 'ajto_nyitva_jobb', 'ajto_zarva', 'legfek', 'rogzitofek', 'villamosfek', 'tulaaram', 'nincs_feszultseg', 'kompresszor', 'perdules', 'fordulatszam', 'fenyszoro'];
const PT: TrackPoint = { x: 0, y: 0, h: 0, heading: 0, grade: 0, cant: 0 };

function clockOf(t: number): string {
  const x = ((t % 86400) + 86400) % 86400;
  const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), s = Math.floor(x % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function atStation(path: TrackPath, s: number, stations: StationData[]): number {
  let best = 0, bd = 1e9;
  for (let i = 0; i < path.data.stops.length; i++) {
    const d = Math.abs(path.data.stops[i] - s);
    if (d < bd) { bd = d; best = i; }
  }
  return bd < 50 ? best : -1;
}

const original = new WeakMap<number[], number[]>();
/**
 * Végállomáson a vonat VÉGE áll az ütközőbaknál, tehát az eleje legalább egy vonathosszal beljebb van. A megállópont az OSM-ben a peron közepe,
 * onnan indítva a szerelvény a bakon túlra lógna. A módosítás csak a két vágány kezdő megállóját érinti.
 */
export function setTerminalStops(net: TrackNetwork, length: number): void {
  for (const p of [net.out, net.in]) { const s = p.data.stops; let o = original.get(s); if (!o) original.set(s, (o = s.slice())); const first = p.id === 'out' ? 0 : s.length - 1; s[first] = Math.max(o[first], length + 2.5); }
}

export function createSimulation(w: SimWorld, o: StartOptions): Simulation {
  const path = w.net.path(o.dir);
  const order = o.dir === 'out' ? 1 : -1;
  const lastIndex = o.dir === 'out' ? w.stations.length - 1 : 0;
  const consist = consistMass(o.units);
  setTerminalStops(w.net, consist.length);
  const controls = new Controls();
  const events: SimEvent[] = [];
  const air = createAir();
  const drive = createDrive();
  const trips: Trip[] = parseTimetable(w.timetable, o.day);
  fillH8Names(w.stations);
  const skipTrip = pickPlayerTrip(trips, w.stations, o.dir, o.station, o.timeOfDay);
  const crossings: CrossingRuntime[] = buildCrossings(w.net);

  const startS = path.data.stops[o.station] ?? 1;
  const pose: TrainPose = {
    id: 'player', spec: { units: o.units, livery: o.livery, numbers: o.units === 2 ? ['911', '912'] : ['911'] },
    track: o.dir, s: startS, dir: 1, speed: 0, doorL: 0, doorR: 0,
    headlight: 1, tail: true, interiorLight: true, panto: 1,
    destination: o.dir === 'out' ? 'Gödöllő' : 'Örs vezér tere', brakeLamp: false, parkingBrake: true,
  };

  const lamps = Object.fromEntries(LAMPS.map((l) => [l, false])) as Record<LampId, boolean>;
  const ind: Indicators = {
    speedKmh: 0, speedLimitKmh: path.speedAt(startS), motorCurrent: 0, brakeCurrent: 0, lineVoltage: 1100,
    mainReservoir: 8, brakePipe: 5, brakeCylinder: 0, notch: 0, mode: '0', odometerM: 0, clock: clockOf(o.timeOfDay),
    lamps, display: pose.destination, nextStop: '',
  };

  let time = o.timeOfDay;
  let autoOn = o.auto;
  let next = o.station + order;
  if (next < 0 || next >= w.stations.length) next = o.station;
  const auto: AutoState = createAuto(o.station, next);
  let doorL = 0, doorR = 0, panto = 1;
  /** nyitva reteszelt ajtóoldal: a nyitógomb elengedése után is nyitva marad, az ajtózárás vagy az elindulás oldja */
  let openL = false, openR = false;
  /** kézi vezetésnél: a következő megállóban már nyílt ajtó, záráskor lép tovább */
  let served = false, latched = false;
  /** az azonos vágányon mögöttünk haladók, hogy késés esetén se érjenek utol */
  const behind = new Map<string, boolean>();
  let slip = false, slipT = 0;
  let prevHorn = 0, prevBell = 0, prevEmerg = false;
  let finished = false;
  let simMsgWrong = false;
  let traffic: TrainPose[] = [];
  const odo0 = 0;
  let odo = odo0;

  const voltage = () => (panto > 0.85 && controls.get('foaramkor') === 1 ? 1100 : 0);

  const doorsClosed = () => doorL < 0.04 && doorR < 0.04;

  function emit(e: SimEvent): void { events.push(e); }

  function refreshTraffic(): void {
    traffic = activeTraffic(w.net, w.stations, trips, time, skipTrip);
    // aki mögöttünk indult, mögöttünk is marad: a követési távolságnál közelebb nem jöhet
    const back = traffic.filter((tr) => {
      if (tr.track !== pose.track) return false;
      if (!behind.has(tr.id)) behind.set(tr.id, tr.s <= pose.s + 1);
      return behind.get(tr.id)!;
    }).sort((a, b) => b.s - a.s);
    let wall = pose.s - consist.length - 160;
    for (const tr of back) { if (tr.s > wall) { tr.s = wall; tr.speed = Math.min(tr.speed, Math.max(0, pose.speed)); } wall = tr.s - 220; }
    traffic = traffic.filter((tr) => tr.s >= 0);
    for (const tr of traffic) {
      const st = atStation(w.net.path(tr.track), tr.s, w.stations);
      if (st >= 0 && tr.speed < 0.4) {
        const side = platformSide(w.stations[st], tr.track);
        tr.doorL = side === 'left' ? 1 : 0;
        tr.doorR = side === 'right' ? 1 : 0;
      } else { tr.doorL = 0; tr.doorR = 0; }
    }
  }

  function followGap(): number {
    let gap = 1e9;
    const len = consist.length;
    for (const tr of traffic) {
      if (tr.track !== pose.track) continue;
      const d = (tr.s - pose.s) * pose.dir;
      if (d > 0 && d < gap) gap = d;
      void len;
    }
    return gap;
  }

  const sim: Simulation = {
    controls, indicators: ind, player: pose,
    get traffic() { return traffic; },
    get time() { return time; }, set time(v: number) { time = v; refreshTraffic(); },
    get nextStation() { return clamp(next, 0, w.stations.length - 1); },
    get distanceToStop() {
      if (next < 0 || next >= path.data.stops.length) return 0;
      return path.data.stops[next] - pose.s;
    },
    get auto() { return autoOn; },
    set auto(v: boolean) {
      if (v === autoOn) return; autoOn = v;
      if (v) { // az automata onnan folytatja, ahol a vonat épp tart
        const here = atStation(path, pose.s, w.stations), still = Math.abs(pose.speed) < 0.5; auto.next = next;
        if (served) { auto.here = next; auto.next = next === lastIndex ? next : next + order; next = auto.next; served = false; auto.phase = 'dwell'; auto.dwell = 6; }
        else if (still && here >= 0 && here !== next) { auto.here = here; auto.phase = 'close'; auto.dwell = 0; }
        else auto.phase = 'drive';
      } else { controls.set('ajto_zar', 0); controls.set('ajto_bal', 0); controls.set('ajto_jobb', 0); controls.set('csengo', 0); controls.set('menetgomb', 0); }
    },
    step(dt: number) {
      dt = clamp(dt, 0, 0.1);
      time += dt;

      if (autoOn && !finished) {
        const r = driveAuto(auto, controls, path, w.stations, o.dir, pose.s, pose.speed, doorL, doorR, dt, lastIndex, order);
        if (r.departed) emit({ type: 'depart', station: auto.here });
        if (r.arrived != null) { emit({ type: 'arrive', station: r.arrived }); next = auto.next; }
        if (r.finished && !finished) { finished = true; emit({ type: 'finish' }); next = auto.here; }
      } else if (!autoOn) {
        // kézi: next a következő megálló a pozíció alapján
        // aki megállás nélkül túlhalad egy megállón, annak a következő lesz a cél
        while (next !== lastIndex && !served && pose.s > path.data.stops[next] + 45) { emit({ type: 'message', text: `Megállás nélkül áthaladtál: ${w.stations[next].name}`, level: 'warn' }); next += order; }
      }

      // áramszedő mozgás
      const pantoCmd = controls.get('aramszedo');
      panto = clamp(panto + (pantoCmd - panto) * Math.min(1, dt * 0.7), 0, 1);

      const powered = voltage() > 400;
      stepAir(air, dt, controls.get('knorr'), controls.get('kompresszor'), powered || controls.get('kompresszor') === 2);

      // ajtók
      const stHere = atStation(path, pose.s, w.stations);
      const stopped = Math.abs(pose.speed) < 0.35;
      const wantL = controls.get('ajto_bal') === 1, wantR = controls.get('ajto_jobb') === 1, wantClose = controls.get('ajto_zar') === 1;
      const canOpen = stopped && stHere >= 0 && nearStop(pose.s, path.data.stops[stHere]);
      if (wantClose || !canOpen) { openL = openR = false; }
      else {
        const side = platformSide(w.stations[stHere], o.dir);
        if (wantL && side === 'left') openL = true;
        if (wantR && side === 'right') openR = true;
        if ((wantL && side !== 'left') || (wantR && side !== 'right')) {
          if (!simMsgWrong) { emit({ type: 'message', text: 'A peron a másik oldalon van.', level: 'warn' }); simMsgWrong = true; }
        } else simMsgWrong = false;
      }
      const wasShut = doorsClosed(), wasOpen = latched; latched = openL || openR;
      if (wasOpen && !latched) emit({ type: 'door', side: doorL > doorR ? 'L' : 'R', open: false });
      doorL = openL ? Math.min(1, doorL + dt / 2.0) : Math.max(0, doorL - dt / 2.2);
      doorR = openR ? Math.min(1, doorR + dt / 2.0) : Math.max(0, doorR - dt / 2.2);
      if (wasShut && !doorsClosed()) emit({ type: 'door', side: openL ? 'L' : 'R', open: true });
      if (!autoOn && !finished) {
        if (!served && stHere === next && Math.max(doorL, doorR) > 0.5) {
          served = true; emit({ type: 'arrive', station: next });
          if (next === lastIndex) { finished = true; emit({ type: 'finish' }); }
        } else if (served && doorsClosed()) { served = false; auto.here = next; next += order; auto.next = next; auto.phase = 'close'; auto.dwell = 0; emit({ type: 'depart', station: auto.here }); }
      }

      const airOk = air.main > 5.2 && air.pipe > 4.6;
      const startOk = canStart(controls, doorsClosed(), airOk);
      const U = voltage();

      path.at(pose.s, PT);
      const grade = PT.grade * pose.dir;
      const curv = path.curvature(pose.s);

      const eBr = electricBrakeForce(consist, controls.get('villamosfek'), pose.speed, U);
      stepDrive(drive, controls, dt, Math.abs(ind.motorCurrent), Math.abs(pose.speed), startOk && controls.get('villamosfek') === 0, (n) => emit({ type: 'contactor', notch: n }));

      let Ftrac = 0;
      if (startOk && drive.notch > 0 && controls.get('villamosfek') === 0) {
        Ftrac = tractForceN(consist, drive.notch, pose.speed, U, drive.reverse);
      }
      const sand = controls.get('homokolo') === 1;
      const mu = adhesionMu(sand, slip) * (o.wet ? 0.72 : 1);
      const Fadh = mu * consist.driven * 9.81;
      if (Ftrac > Fadh) { slip = true; slipT = 0.4; Ftrac = Fadh * 0.55; }
      slipT -= dt; if (slipT <= 0) slip = false;

      const Fair = airBrakeForce(consist, air.cyl, eBr.epBar);
      const Fpark = parkingForce(consist, controls.get('rogzitofek') === 1, pose.speed);
      const Fres = resistN(consist.mass, pose.speed, grade, curv);

      const dirSign = drive.reverse ? -1 : 1;
      pose.dir = dirSign as 1 | -1;
      let F = Ftrac * dirSign - Math.sign(pose.speed || dirSign) * (eBr.force + Fair + Fpark) - Fres;
      if (Math.abs(pose.speed) < 0.04 && Math.abs(Ftrac) < 200 && (eBr.force + Fair + Fpark) > Math.abs(Fres) + 50) {
        pose.speed = 0; F = 0;
      }

      // követési távolság: 80 m alatt lassít, 25 m alatt megáll
      const gap = followGap();
      if (gap < 80 && pose.speed > 0) {
        const want = gap < 25 ? 0 : ((gap - 25) / 55) * 12;
        if (pose.speed > want) F -= consist.mass * Math.min(1.3, 0.4 + (pose.speed - want) * 0.15);
      }

      const a = F / consist.mass;
      pose.speed += a * dt;
      if (Math.abs(pose.speed) < 0.03 && Math.abs(Ftrac) < 100) pose.speed = 0;
      if (pose.speed > VMAX + 0.4) pose.speed = VMAX + 0.4;
      pose.s = clamp(pose.s + pose.speed * dt, 0, path.length);
      if (pose.s <= 0.05 || pose.s >= path.length - 0.05) pose.speed = Math.min(pose.speed, 0);
      odo += Math.abs(pose.speed) * dt;

      // póz / lámpák
      pose.doorL = doorL; pose.doorR = doorR;
      pose.headlight = controls.get('fenyszoro') as 0 | 1 | 2;
      pose.tail = controls.get('zarofeny') === 1;
      pose.interiorLight = controls.get('utasterfeny') === 1;
      pose.panto = panto;
      pose.brakeLamp = air.cyl > 0.4 || eBr.force > 500;
      pose.parkingBrake = controls.get('rogzitofek') === 1;
      pose.destination = o.dir === 'out' ? 'Gödöllő' : 'Örs vezér tere';

      const horn = controls.get('kurt'), bell = controls.get('csengo');
      if (horn !== prevHorn) { emit({ type: 'horn', on: horn === 1 }); prevHorn = horn; }
      if (bell !== prevBell) { emit({ type: 'bell', on: bell === 1 }); prevBell = bell; }
      const emerg = controls.get('knorr') >= 12;
      if (emerg && !prevEmerg) emit({ type: 'emergency' });
      prevEmerg = emerg;

      const Itrac = U > 0 && Ftrac > 0 ? Math.min(490, (Ftrac * Math.max(Math.abs(pose.speed), 0.8)) / U / Math.max(1, o.units) * 1.15) : 0;
      ind.speedKmh = Math.abs(pose.speed) * 3.6;
      ind.speedLimitKmh = path.speedAt(pose.s);
      ind.motorCurrent = controls.get('villamosfek') > 0 ? 0 : Itrac;
      ind.brakeCurrent = eBr.current;
      ind.lineVoltage = U > 0 ? 1100 : 0;
      ind.mainReservoir = air.main;
      ind.brakePipe = air.pipe;
      ind.brakeCylinder = Math.max(air.cyl, eBr.epBar * 0.5);
      ind.notch = drive.notch;
      ind.mode = controls.get('villamosfek') > 0 ? 'villamosfék' : drive.mode;
      ind.odometerM = odo;
      ind.clock = clockOf(time);
      const ns = clamp(next, 0, w.stations.length - 1);
      ind.nextStop = w.stations[ns]?.name ?? '';
      ind.display = `${pose.destination}  →  ${ind.nextStop}`;
      lamps.ajto_nyitva_bal = doorL > 0.05;
      lamps.ajto_nyitva_jobb = doorR > 0.05;
      lamps.ajto_zarva = doorsClosed();
      lamps.legfek = air.cyl > 0.35;
      lamps.rogzitofek = controls.get('rogzitofek') === 1;
      lamps.villamosfek = controls.get('villamosfek') > 0;
      lamps.tulaaram = Itrac > 430 || eBr.current > 430;
      lamps.nincs_feszultseg = U < 400;
      lamps.kompresszor = air.compressorOn;
      lamps.perdules = slip;
      lamps.fordulatszam = ind.speedKmh > ind.speedLimitKmh + 1 || ind.speedKmh > 68;
      lamps.fenyszoro = pose.headlight > 0;

      refreshTraffic();
      const trains = [pose, ...traffic];
      stepCrossings(crossings, trains, dt);
    },
    drainEvents: () => events.splice(0),
    crossing: (node: number) => crossingState(crossings, node),
  };

  refreshTraffic();
  return sim;
}
