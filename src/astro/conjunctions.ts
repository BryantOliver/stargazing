import { AngleBetween, Body, GeoVector, type Observer } from 'astronomy-engine';
import { DAY } from '../shared/time';
import type { Site, SkyEvent } from '../shared/types';
import { astroTime, bodyAt, maxBy, MINUTE, moments, observerAt, separation, sunAltitude } from './core';
import { skyEvent, utcDate, whereToLook } from './event';

const NAKED_EYE = [Body.Mercury, Body.Venus, Body.Mars, Body.Jupiter, Body.Saturn];
const FAINT = [Body.Uranus, Body.Neptune];
const PLANETS = [...NAKED_EYE, ...FAINT];
/** Bright enough, and far enough from the Sun, to catch the eye even when several degrees apart. */
const SHOWY = [Body.Venus, Body.Mars, Body.Jupiter, Body.Saturn];

interface Pair {
  a: Body;
  b: Body;
  /** Closest approach must come within this many degrees. */
  limit: number;
}

const PAIRS: Pair[] = [
  ...NAKED_EYE.map((b) => ({ a: Body.Moon, b, limit: 4 })),
  ...PLANETS.flatMap((a, i) => PLANETS.slice(i + 1).map((b) => ({ a, b, limit: SHOWY.includes(a) && SHOWY.includes(b) ? 5 : 2 }))),
];

const GRID = DAY / 2;
/** The Moon covers under 8 degrees in half a day, so a sample farther out than this cannot hide a close approach. */
const GRID_SLACK = 8;

function geocentricSeparation({ a, b }: Pair, time: number): number {
  const t = astroTime(time);
  return AngleBetween(GeoVector(a, t, true), GeoVector(b, t, true));
}

function refineMinimum(pair: Pair, low: number, high: number): number {
  while (high - low > 10_000) {
    const third = (high - low) / 3;
    if (geocentricSeparation(pair, low + third) < geocentricSeparation(pair, high - third)) high -= third;
    else low += third;
  }
  return (low + high) / 2;
}

interface Approach {
  pair: Pair;
  time: number;
  degrees: number;
}

/** Slow planets can draw together, ease apart and close in again. Within this time that is one approach. */
const SAME_APPROACH = 45 * DAY;

function closestApproaches(from: number, to: number): Approach[] {
  // A grid fixed to whole days gives the same answer, and the same IDs, whenever the search starts.
  const start = Math.floor((from - SAME_APPROACH) / DAY) * DAY;
  const grid = moments(start, start + Math.ceil((to + SAME_APPROACH - start) / GRID) * GRID, GRID);
  const bodies = [Body.Moon, ...PLANETS];
  const vectors = new Map(bodies.map((body) => [body, grid.map((t) => GeoVector(body, astroTime(t), true))]));

  return PAIRS.flatMap((pair) => {
    const other = vectors.get(pair.b) ?? [];
    const distances = (vectors.get(pair.a) ?? []).map((v, i) => {
      const w = other[i];
      return w ? AngleBetween(v, w) : Infinity;
    });
    const approaches = grid.flatMap((middle, i): Approach[] => {
      const [before, here, after] = [distances[i - 1], distances[i], distances[i + 1]];
      if (before === undefined || here === undefined || after === undefined) return [];
      if (here > pair.limit + GRID_SLACK || here > before || here >= after) return [];
      const time = refineMinimum(pair, middle - GRID, middle + GRID);
      const degrees = geocentricSeparation(pair, time);
      return degrees < pair.limit ? [{ pair, time, degrees }] : [];
    });
    const repeated = ({ time, degrees }: Approach) => pair.a !== Body.Moon &&
      approaches.some((o) => o.degrees < degrees && Math.abs(o.time - time) < SAME_APPROACH);
    return approaches.filter((a) => a.time >= from && a.time <= to && !repeated(a));
  });
}

const MIN_ALT = 7;
const MAX_VIEW_SEPARATION = 8;

interface PairView {
  time: number;
  look: { alt: number; az: number };
  degrees: number;
}

function pairAt(observer: Observer, { a, b }: Pair, time: number, sunLimit: number): (PairView & { score: number }) | null {
  const sunAlt = sunAltitude(observer, time);
  if (sunAlt > sunLimit) return null;
  const p = bodyAt(a, observer, time, 'normal');
  const q = bodyAt(b, observer, time, 'normal');
  const alt = Math.min(p.alt, q.alt);
  const degrees = separation(p.raDeg, p.decDeg, q.raDeg, q.decDeg);
  if (alt < MIN_ALT || degrees > MAX_VIEW_SEPARATION) return null;
  // Closeness first, but not at the price of peering through haze or bright twilight.
  const score = -degrees - Math.max(0, 25 - alt) * 0.05 - Math.max(0, sunAlt + 12) * 0.1;
  return { time, look: { alt: q.alt, az: q.az }, degrees, score };
}

function howClose(degrees: number): string {
  if (degrees < 0.35) return 'so close that they almost touch';
  const amount = degrees < 3 ? degrees.toFixed(1) : String(Math.round(degrees));
  return `about ${amount} degrees apart, ${degrees < 1 ? 'close enough for one low-power telescope view' :
    degrees < 5.5 ? 'close enough to share a binocular view' : 'a little wider than most binocular views'}`;
}

export function conjunctionEvents(site: Site, from: number, to: number): SkyEvent[] {
  const observer = observerAt(site);
  return closestApproaches(from, to).flatMap(({ pair, time, degrees }) => {
    const faint = FAINT.includes(pair.b);
    const views = moments(time - DAY, time + DAY, 20 * MINUTE)
      .map((t) => pairAt(observer, pair, t, faint ? -12 : -6))
      .filter((view) => view !== null);
    const best = maxBy(views, (view) => view.score);
    // A pairing lost in daylight or below the horizon is not an event for this site.
    if (!best) return [];

    const moon = pair.a === Body.Moon;
    const names = moon ? `the Moon and ${pair.b}` : `${pair.a} and ${pair.b}`;
    const striking = moon ? degrees < 3 && [Body.Venus, Body.Jupiter].includes(pair.b) : !faint && degrees < 2.5;
    return [skyEvent(site, {
      id: `conjunction-${pair.a.toLowerCase()}-${pair.b.toLowerCase()}-${utcDate(time)}`,
      kind: 'conjunction',
      title: `${pair.a} close to ${pair.b}`,
      time,
      view: best,
      detail: `Look ${whereToLook(best.look)} for ${names}, ${howClose(best.degrees)}.` +
        (faint ? ` ${pair.b} is too faint to see without ${pair.b === Body.Uranus ? 'binoculars' : 'a telescope'}.` : ''),
      importance: !striking ? 1 : !moon && degrees < 1 ? 3 : 2,
    })];
  });
}
