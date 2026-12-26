import { Body, MoonPhase, SearchAltitude, SearchRiseSet, type AstroTime, type Observer } from 'astronomy-engine';
import { addDays, DAY, HOUR, zonedTime } from '../shared/time';
import type { DarknessLevel, HourSky, NightAstro, Site } from '../shared/types';
import { astroTime, bodyAt, epochMs, moonState, observerAt, sunAltitude, wrap180 } from './core';

const QUARTERS = ['New Moon', 'First quarter', 'Full Moon', 'Last quarter'] as const;
const BETWEEN = ['Waxing crescent', 'Waxing gibbous', 'Waning gibbous', 'Waning crescent'] as const;
/** The Moon moves about 12 degrees a day, so this names a quarter on the one night nearest to it. */
const QUARTER_HALF_WIDTH = 6.1;

export function phaseName(longitude: number): string {
  const nearest = Math.round(longitude / 90) % 4;
  if (Math.abs(wrap180(longitude - nearest * 90)) <= QUARTER_HALF_WIDTH) return QUARTERS[nearest] ?? 'New Moon';
  return BETWEEN[Math.floor(longitude / 90) % 4] ?? 'Waxing crescent';
}

export function nightBounds(site: Site, key: string): { start: number; end: number } {
  return { start: zonedTime(key, 12, site.timeZone), end: zonedTime(addDays(key, 1), 12, site.timeZone) };
}

type Crossing = (direction: 1 | -1, from: number, limitDays: number) => AstroTime | null;

interface Dip {
  dusk: number | null;
  dawn: number | null;
}

/**
 * The Sun's descent through a level and the ascent that follows it. Searching for dawn after dusk matters near
 * the poles, where a short noon day can put a rise before the set inside the same noon-to-noon interval.
 */
function findDip(crossing: Crossing, start: number, end: number): Dip {
  const first = (direction: 1 | -1, from: number) => {
    const found = crossing(direction, from, (end - from) / DAY);
    const time = found && epochMs(found);
    return time !== null && time < end ? time : null;
  };
  const dusk = first(-1, start);
  return { dusk, dawn: first(1, dusk ?? start) };
}

const BRIGHT_PLANETS = [Body.Venus, Body.Mars, Body.Jupiter, Body.Saturn];

function skyAt(observer: Observer, time: number): HourSky {
  const moon = moonState(observer, time);
  return {
    time,
    sunAlt: sunAltitude(observer, time),
    moonAlt: moon.alt,
    moonAz: moon.az,
    moonIllum: moon.illumination,
    moonPhaseAngle: moon.phaseAngle,
    planetAlt: Math.max(moon.alt, ...BRIGHT_PLANETS.map((body) => bodyAt(body, observer, time, 'normal').alt)),
  };
}

export function buildNight(site: Site, key: string): NightAstro {
  const { start, end } = nightBounds(site, key);
  const observer = observerAt(site);
  const horizon = (body: Body): Crossing => (direction, from, limit) =>
    SearchRiseSet(body, observer, direction, astroTime(from), limit);
  const below = (altitude: number) =>
    findDip((direction, from, limit) => SearchAltitude(Body.Sun, observer, direction, astroTime(from), limit, altitude), start, end);

  const day = findDip(horizon(Body.Sun), start, end);
  const civil = below(-6);
  const nautical = below(-12);
  const astronomical = below(-18);

  const altitudeAtStart = sunAltitude(observer, start);
  const reaches = (dip: Dip, level: number) => dip.dusk !== null || dip.dawn !== null || altitudeAtStart < level;
  const darkest: DarknessLevel =
    reaches(astronomical, -18) ? 'astronomical' : reaches(nautical, -12) ? 'nautical' : reaches(civil, -6) ? 'civil' : 'none';

  const middle = (start + end) / 2;
  const phaseLongitude = MoonPhase(astroTime(middle));
  const moonCrossing = (direction: 1 | -1) => {
    const found = horizon(Body.Moon)(direction, start, (end - start) / DAY);
    return found && epochMs(found) < end ? epochMs(found) : null;
  };

  const hours: HourSky[] = [];
  for (let t = Math.ceil(start / HOUR) * HOUR; t < end; t += HOUR) hours.push(skyAt(observer, t));

  return {
    key, start, end,
    sunset: day.dusk,
    civilDusk: civil.dusk,
    nauticalDusk: nautical.dusk,
    astroDusk: astronomical.dusk,
    astroDawn: astronomical.dawn,
    nauticalDawn: nautical.dawn,
    civilDawn: civil.dawn,
    sunrise: day.dawn,
    darkest,
    moon: {
      illumination: moonState(observer, middle).illumination,
      phaseName: phaseName(phaseLongitude),
      phaseLongitude,
      rise: moonCrossing(1),
      set: moonCrossing(-1),
    },
    hours,
  };
}
