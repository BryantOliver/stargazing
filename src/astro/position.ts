import { Body, Horizon, Illumination, Refraction, Rotation_EQJ_HOR } from 'astronomy-engine';
import type { Horizontal, Site } from '../shared/types';
import { asinDeg, astroTime, atan2Deg, bodyAt, cosDeg, observerAt, sinDeg, wrap360 } from './core';

/** J2000 points. The rotation is found once, so a whole star map costs little more than one star. */
export function horizontalBatch(
  site: Site, points: readonly (readonly [number, number])[], time: number,
): Horizontal[] {
  // Rows are the J2000 x, y, z axes; columns are north, west and up.
  const [x, y, z] = Rotation_EQJ_HOR(astroTime(time), observerAt(site)).rot as [Row, Row, Row];
  return points.map(([ra, dec]) => {
    const px = cosDeg(dec) * cosDeg(ra);
    const py = cosDeg(dec) * sinDeg(ra);
    const pz = sinDeg(dec);
    const north = x[0] * px + y[0] * py + z[0] * pz;
    const west = x[1] * px + y[1] * py + z[1] * pz;
    const up = x[2] * px + y[2] * py + z[2] * pz;
    const alt = asinDeg(up);
    return { alt: alt + Refraction('normal', alt), az: wrap360(atan2Deg(-west, north)) };
  });
}

type Row = [number, number, number];

export function horizontalAt(
  site: Site, raDeg: number, decDeg: number, time: number, frame: 'j2000' | 'ofdate',
): Horizontal {
  if (frame === 'j2000') {
    const [point] = horizontalBatch(site, [[raDeg, decDeg]], time);
    if (point) return point;
  }
  const { altitude, azimuth } = Horizon(astroTime(time), observerAt(site), raDeg / 15, decDeg, 'normal');
  return { alt: altitude, az: azimuth };
}

export interface SolarSystemBody extends Horizontal {
  id: string;
  name: string;
  kind: 'planet' | 'moon';
  /** Topocentric, of date. */
  raDeg: number;
  decDeg: number;
  magnitude: number;
}

const BODIES = [
  Body.Moon, Body.Mercury, Body.Venus, Body.Mars, Body.Jupiter, Body.Saturn, Body.Uranus, Body.Neptune,
] as const;

export function solarSystemAt(site: Site, time: number): SolarSystemBody[] {
  const observer = observerAt(site);
  return BODIES.map((body) => {
    const { raDeg, decDeg, alt, az } = bodyAt(body, observer, time, 'normal');
    return {
      id: body.toLowerCase(),
      name: body,
      kind: body === Body.Moon ? 'moon' : 'planet',
      raDeg, decDeg, alt, az,
      magnitude: Illumination(body, astroTime(time)).mag,
    };
  });
}
