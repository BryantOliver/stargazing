import {
  ecfToLookAngles, eciToEcf, gstime, jday, json2satrec, propagate, shadowFraction, sunPos, type OMMJsonObject, type SatRec,
} from 'satellite.js';
import { DAY } from '../shared/time';
import type { Horizontal, IssPass, Site } from '../shared/types';
import { maxBy, MINUTE, moments, observerAt, sunAltitude, wrap360 } from './core';

const MAX_AGE = 14 * DAY;
const MIN_ALT = 10;
/** Bright enough to find once the Sun is this far down at the site. */
const SUN_LIMIT = -4;
const SECOND = MINUTE / 60;
const STEP = MINUTE;
const FINE_STEP = 5 * SECOND;
/** Anything briefer is over before it is found. */
const MIN_DURATION = 20 * SECOND;

const ELEMENTS = [
  'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY', 'BSTAR',
  'MEAN_MOTION_DOT', 'MEAN_MOTION_DDOT', 'NORAD_CAT_ID',
] as const;

function isOmm(value: unknown): value is OMMJsonObject {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const numeric = (key: string) => {
    const v = record[key];
    return (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v));
  };
  return typeof record.EPOCH === 'string' && ELEMENTS.every(numeric) &&
    Number(record.MEAN_MOTION) > 0 && Number(record.ECCENTRICITY) >= 0 && Number(record.ECCENTRICITY) < 1;
}

const epochOf = ({ EPOCH }: OMMJsonObject) => Date.parse(EPOCH.endsWith('Z') ? EPOCH : `${EPOCH}Z`);

interface Fix extends Horizontal {
  sunlit: boolean;
}

function tracker(satrec: SatRec, site: Site): (time: number) => Fix | null {
  const rad = Math.PI / 180;
  const place = { latitude: site.lat * rad, longitude: site.lon * rad, height: site.elevationM / 1000 };
  return (time) => {
    const date = new Date(time);
    const state = propagate(satrec, date);
    if (!state) return null;
    const look = ecfToLookAngles(place, eciToEcf(state.position, gstime(date)));
    return {
      alt: look.elevation / rad,
      az: wrap360(look.azimuth / rad),
      sunlit: shadowFraction(sunPos(jday(date)).rsun, state.position) < 0.5,
    };
  };
}

/** The last moment, going from `inside` towards `outside`, at which the test still holds. */
function edge(inside: number, outside: number, holds: (time: number) => boolean): number {
  let [yes, no] = [inside, outside];
  while (Math.abs(no - yes) > SECOND / 2) {
    const middle = (yes + no) / 2;
    if (holds(middle)) yes = middle;
    else no = middle;
  }
  return Math.round(yes);
}

function visiblePart(at: (time: number) => Fix | null, darkAt: (time: number) => boolean, culmination: number): IssPass | null {
  const seen = (time: number) => {
    const fix = at(time);
    return fix !== null && fix.alt >= MIN_ALT && fix.sunlit && darkAt(time);
  };
  // The station is above 10 degrees for at most about seven minutes, so this span holds the whole pass.
  const span = moments(culmination - 6 * MINUTE, culmination + 6 * MINUTE, FINE_STEP);
  const from = span.findIndex(seen);
  if (from < 0) return null;
  const length = span.slice(from).findIndex((time) => !seen(time));
  const visible = span.slice(from, length < 0 ? undefined : from + length);
  const [first] = visible;
  const last = visible.at(-1);
  if (first === undefined || last === undefined) return null;

  const start = edge(first, first - FINE_STEP, seen);
  const end = edge(last, last + FINE_STEP, seen);
  if (end - start < MIN_DURATION) return null;
  const highest = (times: number[]) => maxBy(times, (time) => at(time)?.alt ?? null) ?? start;
  const roughPeak = highest([start, ...visible, end]);
  // Overhead, the station crosses a degree a second, so the step above is too coarse for the peak.
  const peak = highest(moments(Math.max(start, roughPeak - FINE_STEP), Math.min(end, roughPeak + FINE_STEP), SECOND / 2));
  const [a, b, c] = [start, peak, end].map(at);
  const after = at(end + SECOND);
  if (!a || !b || !c) return null;
  return {
    start, peak, end,
    startAz: a.az, peakAz: b.az, peakAlt: b.alt, endAz: c.az,
    endsInShadow: after !== null && !after.sunlit && after.alt >= MIN_ALT,
  };
}

export function issPasses(site: Site, omm: unknown, from: number, days: number): IssPass[] {
  if (!isOmm(omm)) return [];
  const epoch = epochOf(omm);
  if (!(Math.abs(from - epoch) <= MAX_AGE)) return [];
  const satrec = json2satrec(omm);
  if (satrec.error) return [];

  const at = tracker(satrec, site);
  const observer = observerAt(site);
  const darkAt = (time: number) => sunAltitude(observer, time) < SUN_LIMIT;
  // The Sun moves under 2 degrees in the half-length of a pass, so this safely skips daytime ones.
  const nearlyDark = (time: number) => sunAltitude(observer, time) < SUN_LIMIT + 3;
  // Drag makes predictions drift, so nothing is offered beyond the age at which the elements are refused.
  const to = Math.min(from + days * DAY, epoch + MAX_AGE);

  const passes: IssPass[] = [];
  let [older, newer] = [-Infinity, -Infinity];
  for (let time = from - STEP; time <= to + STEP; time += STEP) {
    const alt = at(time)?.alt ?? -90;
    const middle = time - STEP;
    // A minute's sampling can miss the top of a pass by a few degrees, so near misses are examined too.
    if (newer > MIN_ALT - 8 && newer >= older && newer > alt && nearlyDark(middle)) {
      const pass = visiblePart(at, darkAt, middle);
      if (pass && pass.end > from && pass.start <= to) passes.push(pass);
    }
    [older, newer] = [newer, alt];
  }
  return passes;
}
