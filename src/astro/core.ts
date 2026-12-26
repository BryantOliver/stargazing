import { AstroTime, Body, Equator, Horizon, Illumination, Observer } from 'astronomy-engine';
import { HOUR } from '../shared/time';
import type { Horizontal, Site } from '../shared/types';

export const MINUTE = HOUR / 60;

const RAD = Math.PI / 180;
export const sinDeg = (deg: number) => Math.sin(deg * RAD);
export const cosDeg = (deg: number) => Math.cos(deg * RAD);
export const asinDeg = (x: number) => Math.asin(clamp(x, -1, 1)) / RAD;
export const acosDeg = (x: number) => Math.acos(clamp(x, -1, 1)) / RAD;
export const atan2Deg = (y: number, x: number) => Math.atan2(y, x) / RAD;
export const wrap360 = (deg: number) => ((deg % 360) + 360) % 360;
export const wrap180 = (deg: number) => wrap360(deg + 180) - 180;

export function clamp(x: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, x));
}

export const astroTime = (time: number) => new AstroTime(new Date(time));
export const epochMs = (time: AstroTime) => time.date.getTime();
export const observerAt = (site: Site) => new Observer(site.lat, site.lon, site.elevationM);

export interface BodyPosition extends Horizontal {
  /** Topocentric, of date. */
  raDeg: number;
  decDeg: number;
  distanceAu: number;
}

export function bodyAt(body: Body, observer: Observer, time: number, refraction?: 'normal'): BodyPosition {
  const t = astroTime(time);
  const eq = Equator(body, t, observer, true, true);
  const { altitude, azimuth } = Horizon(t, observer, eq.ra, eq.dec, refraction);
  return { raDeg: eq.ra * 15, decDeg: eq.dec, distanceAu: eq.dist, alt: altitude, az: azimuth };
}

/** Geometric, because twilight is defined without refraction. */
export const sunAltitude = (observer: Observer, time: number) => bodyAt(Body.Sun, observer, time).alt;

export interface MoonState extends Horizontal {
  /** 0 = full, 180 = new */
  phaseAngle: number;
  illumination: number;
}

export function moonState(observer: Observer, time: number): MoonState {
  const { alt, az } = bodyAt(Body.Moon, observer, time, 'normal');
  const light = Illumination(Body.Moon, astroTime(time));
  return { alt, az, phaseAngle: light.phase_angle, illumination: light.phase_fraction };
}

export function separation(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const h = sinDeg((lat2 - lat1) / 2) ** 2 + cosDeg(lat1) * cosDeg(lat2) * sinDeg((lon2 - lon1) / 2) ** 2;
  return 2 * asinDeg(Math.sqrt(h));
}

export function maxBy<T>(items: Iterable<T>, score: (item: T) => number | null): T | null {
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const item of items) {
    const s = score(item);
    if (s !== null && s > bestScore) {
      best = item;
      bestScore = s;
    }
  }
  return best;
}

/** Evenly spaced moments from start to end, always including both. */
export function moments(start: number, end: number, step: number): number[] {
  if (end < start) return [];
  const out: number[] = [];
  for (let t = start; t < end; t += step) out.push(t);
  out.push(end);
  return out;
}
