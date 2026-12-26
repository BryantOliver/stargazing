import { HOUR } from '../shared/time';
import type { KpPoint, NightAstro, Site } from '../shared/types';

const RAD = Math.PI / 180;
const POLE = { lat: 80.8, lon: -72.8 };

/** Centred-dipole geomagnetic latitude: good to a few degrees, enough for a horizon-level estimate. */
export function geomagneticLatitude(lat: number, lon: number): number {
  const s =
    Math.sin(lat * RAD) * Math.sin(POLE.lat * RAD) +
    Math.cos(lat * RAD) * Math.cos(POLE.lat * RAD) * Math.cos((lon - POLE.lon) * RAD);
  return Math.asin(s) / RAD;
}

export interface AuroraOutlook {
  peakKp: number;
  peakTime: number;
  neededKp: number;
  chance: 'likely' | 'possible' | 'unlikely';
  direction: 'north' | 'south';
}

/** Aurora needs a sky darker than about halfway through nautical twilight. */
const SUN_LIMIT = -9;

export function darkSpan(astro: NightAstro): { from: number; to: number } | null {
  const dark = astro.hours.filter((h) => h.sunAlt <= SUN_LIMIT);
  const [first] = dark;
  const last = dark.at(-1);
  return first && last ? { from: first.time, to: last.time + HOUR } : null;
}

/** NOAA puts the edge of the auroral oval near 66.5 degrees geomagnetic at Kp 0, moving about 2 degrees per step. */
export function auroraOutlook(site: Site, points: KpPoint[], astro: NightAstro): AuroraOutlook | null {
  const dark = darkSpan(astro);
  if (!dark) return null;
  // Each value covers three hours from its time.
  const peak = points.filter((p) => p.time > dark.from - 3 * HOUR && p.time < dark.to)
    .reduce<KpPoint | null>((best, p) => (!best || p.kp > best.kp ? p : best), null);
  if (!peak) return null;
  const magnetic = geomagneticLatitude(site.lat, site.lon);
  // Tall aurora can be seen low on the horizon from roughly 5 degrees beyond the oval.
  const horizonKp = (66.5 - (Math.abs(magnetic) + 5)) / 2;
  const overheadKp = (66.5 - Math.abs(magnetic)) / 2;
  const chance = peak.kp >= overheadKp ? 'likely' : peak.kp >= horizonKp ? 'possible' : 'unlikely';
  return {
    peakKp: peak.kp, peakTime: Math.max(peak.time, dark.from), neededKp: Math.max(0, horizonKp), chance,
    direction: magnetic >= 0 ? 'north' : 'south',
  };
}
