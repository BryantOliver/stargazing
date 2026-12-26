import type { Bortle, Horizontal } from '../shared/types';
import { separation, sinDeg, type MoonState } from './core';

/** Typical moonless zenith brightness, mag per square arcsecond. */
const ZENITH: Record<Bortle, number> = {
  1: 22, 2: 21.9, 3: 21.8, 4: 21.1, 5: 20, 6: 19.2, 7: 18.7, 8: 18.1, 9: 17.5,
};
const EXTINCTION = 0.2;

const toNanolamberts = (mag: number) => 34.08 * Math.exp(20.7233 - 0.92104 * mag);
const toMagnitude = (nl: number) => (20.7233 - Math.log(nl / 34.08)) / 0.92104;

/** Krisciunas & Schaefer (1991): moonlight scattered into the direction being looked at, in nanolamberts. */
function moonlight(moon: MoonState, target: Horizontal): number {
  if (moon.alt <= 0) return 0;
  const phase = moon.phaseAngle;
  const intensity = 10 ** (-0.4 * (3.84 + 0.026 * phase + 4e-9 * phase ** 4));
  const rho = separation(moon.az, moon.alt, target.az, target.alt);
  const scatter = 10 ** 5.36 * (1.06 + sinDeg(90 - rho) ** 2) + 10 ** (6.15 - rho / 40);
  const airmass = (alt: number) => 1 / Math.sqrt(1 - 0.96 * (1 - sinDeg(alt) ** 2));
  return scatter * intensity * 10 ** (-0.4 * EXTINCTION * airmass(moon.alt)) *
    (1 - 10 ** (-0.4 * EXTINCTION * airmass(target.alt)));
}

/** Zenith twilight in V after Patat et al. (2006), then a straight fade to nothing at -18 degrees. */
function twilight(sunAlt: number): number {
  if (sunAlt <= -18) return 0;
  const depth = Math.max(0, -sunAlt - 5);
  const mag = depth <= 10 ? 11.84 + 1.518 * depth - 0.057 * depth ** 2 : 21.32 + (depth - 10) * 0.9;
  return toNanolamberts(mag);
}

/** Sky brightness towards a target, mag per square arcsecond; larger is darker. */
export function skyBrightness(bortle: Bortle, sunAlt: number, moon: MoonState, target: Horizontal): number {
  return toMagnitude(toNanolamberts(ZENITH[bortle]) + twilight(sunAlt) + moonlight(moon, target));
}

/** Faintest star visible to the naked eye under a sky of that brightness. */
export function limitingMagnitude(brightness: number): number {
  return 7.93 - 5 * Math.log10(10 ** (4.316 - brightness / 5) + 1);
}
