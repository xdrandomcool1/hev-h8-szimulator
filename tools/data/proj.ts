// WGS84 → EOV (EPSG:23700) → helyi méter (origó: Örs vezér tere kifelé megállópont).
import proj4 from 'proj4';

const EOV = '+proj=somerc +lat_0=47.14439372222222 +lon_0=19.04857177777778 +k_0=0.99993 +x_0=650000 +y_0=200000 +ellps=GRS67 +towgs84=52.17,-71.82,-14.9,0,0,0,0 +units=m +no_defs';
export const ORIGIN_EOV: [number, number] = [656764.963, 239963.598];
const conv = proj4('EPSG:4326', EOV);

export function toLocal(lat: number, lon: number): [number, number] {
  const [e, n] = conv.forward([lon, lat]);
  return [e - ORIGIN_EOV[0], n - ORIGIN_EOV[1]];
}
export function toLatLon(x: number, y: number): [number, number] {
  const [lon, lat] = conv.inverse([x + ORIGIN_EOV[0], y + ORIGIN_EOV[1]]);
  return [lat, lon];
}
