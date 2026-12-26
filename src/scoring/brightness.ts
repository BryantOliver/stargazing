import type { Bortle, HourSky } from '../shared/types';
import { clamp } from './math';

/** Typical moonless zenith brightness for each Bortle class, V mag/arcsec2, natural glow included. */
const BORTLE_MAG: Record<Bortle, number> = {
  1: 21.9, 2: 21.7, 3: 21.45, 4: 20.8, 5: 19.8, 6: 18.9, 7: 18.25, 8: 17.8, 9: 17.3,
};
/** V-band extinction, mag per air mass, for a typical low-altitude site in clear air. */
const EXTINCTION = 0.2;
const RAD = Math.PI / 180;

const toNanolamberts = (mag: number) => 34.08 * Math.exp(20.7233 - 0.92104 * mag);
const toMag = (nanolamberts: number) => (20.7233 - Math.log(nanolamberts / 34.08)) / 0.92104;

/** Straight-line fit in magnitudes: about 13 at the end of civil twilight and 19.8 at the end of nautical. */
function twilight(sunAlt: number): number {
  return toNanolamberts(clamp(13 - 1.13 * (sunAlt + 6), 3, 40));
}

/** Krisciunas and Schaefer (1991), evaluated at the zenith. */
function moonlight({ moonAlt, moonPhaseAngle }: HourSky): number {
  if (moonAlt <= 0) return 0;
  const phase = Math.abs(moonPhaseAngle);
  const separation = 90 - moonAlt;
  const illuminance = 10 ** (-0.4 * (3.84 + 0.026 * phase + 4e-9 * phase ** 4));
  const scattering = 10 ** 5.36 * (1.06 + Math.cos(separation * RAD) ** 2) + 10 ** (6.15 - separation / 40);
  const moonAirMass = (1 - 0.96 * Math.sin(separation * RAD) ** 2) ** -0.5;
  return scattering * illuminance * 10 ** (-0.4 * EXTINCTION * moonAirMass) * (1 - 10 ** (-0.4 * EXTINCTION));
}

/** The darkest the site's zenith gets, V mag/arcsec2. */
export const siteMag = (bortle: Bortle) => BORTLE_MAG[bortle];

/** Zenith brightness now, V mag/arcsec2. Light adds up linearly, so the sum is done in nanolamberts. */
export function skyMagnitude(sky: HourSky, bortle: Bortle): number {
  return toMag(toNanolamberts(siteMag(bortle)) + twilight(sky.sunAlt) + moonlight(sky));
}

/** How many magnitudes brighter the Moon makes the zenith at this site. Small in a bright city. */
export function moonGlow(sky: HourSky, bortle: Bortle): number {
  return skyMagnitude({ ...sky, moonAlt: -90 }, bortle) - skyMagnitude(sky, bortle);
}
