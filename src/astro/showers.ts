import { Body, GeoVector, RotateVector, Rotation_EQJ_ECL, SphereFromVector } from 'astronomy-engine';
import { DAY, nightKey } from '../shared/time';
import type { Horizontal, Site, SkyEvent } from '../shared/types';
import {
  asinDeg, astroTime, atan2Deg, cosDeg, maxBy, MINUTE, moments, moonState, observerAt, sinDeg, sunAltitude,
  wrap180, wrap360, type MoonState,
} from './core';
import { skyEvent, whereToLook } from './event';
import { nightBounds } from './night';
import { horizontalAt } from './position';
import { limitingMagnitude, skyBrightness } from './skyglow';

export interface MeteorShower {
  code: string;
  name: string;
  /** Usual activity, MM-DD. May run over the new year. */
  activeFrom: string;
  activeTo: string;
  /** Solar longitude of the maximum, J2000, degrees. */
  solarLongitude: number;
  /** Radiant at maximum, J2000, degrees. */
  raDeg: number;
  decDeg: number;
  speedKmS: number;
  populationIndex: number;
  zhr: number;
  /** How fast activity falls away from the peak, in powers of ten per degree of solar longitude. */
  decay: number;
}

type Row = [string, string, string, string, number, number, number, number, number, number, number];

/**
 * IMO Meteor Shower Calendar 2027, Table 5. The last column is not from the IMO: it is an approximate slope after
 * Jenniskens (1994), given only where the peak is sharp enough to matter within a night. 0 means broad or unknown.
 */
const TABLE: Row[] = [
  ['QUA', 'Quadrantid', '12-28', '01-12', 283.15, 230, 49, 41, 2.1, 80, 2],
  ['ACE', 'Alpha Centaurid', '01-31', '02-20', 319.4, 211, -58, 58, 2, 6, 0],
  ['LYR', 'Lyrid', '04-14', '04-30', 32.32, 271, 34, 49, 2.1, 18, 0.22],
  ['ETA', 'Eta Aquariid', '04-19', '05-28', 45.5, 338, -1, 66, 2.4, 50, 0.08],
  ['CAP', 'Alpha Capricornid', '07-03', '08-15', 128, 307, -10, 23, 2.5, 5, 0],
  ['SDA', 'Southern Delta Aquariid', '07-12', '08-23', 128, 340, -16, 41, 2.5, 25, 0.09],
  ['PER', 'Perseid', '07-17', '08-24', 140, 48, 58, 59, 2.2, 110, 0.35],
  ['AUR', 'Aurigid', '08-28', '09-05', 158.6, 91, 39, 66, 2.5, 6, 0.19],
  ['DRA', 'Draconid', '10-06', '10-10', 195.4, 263, 56, 20, 2.6, 5, 0],
  ['ORI', 'Orionid', '10-02', '11-07', 208, 95, 16, 66, 2.5, 20, 0.12],
  ['STA', 'Southern Taurid', '09-20', '11-20', 223, 52, 15, 27, 2.3, 7, 0],
  ['NTA', 'Northern Taurid', '10-20', '12-10', 230, 58, 22, 29, 2.3, 5, 0],
  ['LEO', 'Leonid', '11-06', '11-30', 235.27, 152, 22, 71, 2.5, 15, 0.39],
  ['GEM', 'Geminid', '12-04', '12-20', 262.2, 112, 33, 35, 2.6, 150, 0.4],
  ['URS', 'Ursid', '12-17', '12-26', 270.7, 217, 76, 33, 2.8, 10, 0.9],
];

export const meteorShowers: readonly MeteorShower[] = TABLE.map(
  ([code, name, activeFrom, activeTo, solarLongitude, raDeg, decDeg, speedKmS, populationIndex, zhr, decay]) =>
    ({ code, name, activeFrom, activeTo, solarLongitude, raDeg, decDeg, speedKmS, populationIndex, zhr, decay }),
);

const SIDEREAL_YEAR = 365.25636 * DAY;
const TO_ECLIPTIC_J2000 = Rotation_EQJ_ECL();

/** The Sun's longitude against the fixed J2000 ecliptic, which is what the IMO tabulates. */
export function solarLongitudeJ2000(time: number): number {
  return SphereFromVector(RotateVector(TO_ECLIPTIC_J2000, GeoVector(Body.Sun, astroTime(time), true))).lon;
}

/** Every moment in [from, to] at which the Sun reaches the longitude. */
export function solarLongitudeTimes(longitude: number, from: number, to: number): number[] {
  const out: number[] = [];
  const firstGuess = from + (wrap360(longitude - solarLongitudeJ2000(from)) / 360) * SIDEREAL_YEAR;
  for (let guess = firstGuess; guess <= to + 3 * DAY; guess += SIDEREAL_YEAR) {
    let t = guess;
    for (let i = 0; i < 6; i++) t += (wrap180(longitude - solarLongitudeJ2000(t)) / 360) * SIDEREAL_YEAR;
    if (t >= from && t <= to) out.push(t);
  }
  return out;
}

const LOOK_DISTANCE = 45;

function offset(from: Horizontal, bearing: number, distance: number): Horizontal {
  const alt = asinDeg(sinDeg(from.alt) * cosDeg(distance) + cosDeg(from.alt) * sinDeg(distance) * cosDeg(bearing));
  const az = from.az + atan2Deg(
    sinDeg(bearing) * sinDeg(distance) * cosDeg(from.alt), cosDeg(distance) - sinDeg(from.alt) * sinDeg(alt),
  );
  return { alt, az: wrap360(az) };
}

const BEARINGS = Array.from({ length: 24 }, (_, i) => i * 15);

/** The darkest comfortable patch of sky at a set distance from the radiant, where trails are long enough to notice. */
function lookDirection(site: Site, radiant: Horizontal, sunAlt: number, moon: MoonState): Horizontal | null {
  const options = BEARINGS.map((bearing) => offset(radiant, bearing, LOOK_DISTANCE))
    .filter(({ alt }) => alt >= 30 && alt <= 75);
  return maxBy(options, (look) => skyBrightness(site.bortle, sunAlt, moon, look) - Math.abs(look.alt - 55) / 100);
}

interface ShowerView {
  time: number;
  look: Horizontal;
  /** Meteors an hour one person might count here under a clear sky. */
  rate: number;
  moonlit: boolean;
}

const MIN_RADIANT_ALT = 10;
const DARK_ENOUGH = -12;

function viewAt(site: Site, shower: MeteorShower, peak: number, time: number): ShowerView | null {
  const observer = observerAt(site);
  const sunAlt = sunAltitude(observer, time);
  if (sunAlt > DARK_ENOUGH) return null;
  const radiant = horizontalAt(site, shower.raDeg, shower.decDeg, time, 'j2000');
  if (radiant.alt < MIN_RADIANT_ALT) return null;
  const moon = moonState(observer, time);
  const look = lookDirection(site, radiant, sunAlt, moon);
  if (!look) return null;

  const limitWith = (m: MoonState) => limitingMagnitude(skyBrightness(site.bortle, sunAlt, m, look));
  const limit = limitWith(moon);
  const fromPeak = Math.abs(((time - peak) / SIDEREAL_YEAR) * 360);
  const rate = shower.zhr * sinDeg(radiant.alt) * shower.populationIndex ** (limit - 6.5) * 10 ** (-shower.decay * fromPeak);
  return { time, look, rate, moonlit: limitWith({ ...moon, alt: -90 }) - limit > 0.4 };
}

function ratePhrase(rate: number): string {
  if (rate < 1.5) return 'Expect no more than about one meteor an hour here, even under a clear sky';
  const rounded = rate < 10 ? Math.round(rate) : Math.round(rate / 5) * 5;
  return `Expect roughly ${rounded} meteors an hour here under a clear sky`;
}

function showerEvent(site: Site, shower: MeteorShower, peak: number): SkyEvent {
  const { start, end } = nightBounds(site, nightKey(peak, site.timeZone));
  const views = moments(start, end, 10 * MINUTE)
    .map((time) => viewAt(site, shower, peak, time))
    .filter((view) => view !== null);
  const best = maxBy(views, (view) => view.rate);
  const seen = best && best.rate >= 0.5 ? best : null;

  let detail: string;
  if (seen) {
    const moonNote = seen.moonlit ? ', with moonlight hiding the fainter ones' : '';
    detail = `${ratePhrase(seen.rate)}${moonNote}. Look ${whereToLook(seen.look)}: that is about ` +
      `${LOOK_DISTANCE} degrees from where the meteors seem to come from, where trails look longest.`;
  } else if (best) {
    detail = 'Too few meteors would be visible from here to be worth waiting for.';
  } else {
    detail = 'From here the meteors\' point of origin is never well up in a dark sky on the peak night.';
  }

  return skyEvent(site, {
    id: `shower-${shower.code.toLowerCase()}-${new Date(peak).getUTCFullYear()}`,
    kind: 'meteor-shower',
    title: `${shower.name} meteor shower peak`,
    time: peak,
    view: seen && { time: seen.time, look: seen.look },
    detail,
    importance: !seen || seen.rate < 8 ? 1 : seen.rate < 25 ? 2 : 3,
  });
}

export function showerEvents(site: Site, from: number, to: number): SkyEvent[] {
  return meteorShowers.flatMap((shower) =>
    solarLongitudeTimes(shower.solarLongitude, from, to).map((peak) => showerEvent(site, shower, peak)));
}
