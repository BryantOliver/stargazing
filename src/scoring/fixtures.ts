/** Hand-built nights and weather for tests. Nothing in the app imports this file. */
import type { Forecast, HourSky, HourWeather, NightAstro, Site } from '../shared/types';
import { DAY, HOUR } from '../shared/time';

export const START = Date.UTC(2027, 0, 7, 12);
export const at = (hour: number, minute = 0) => START + ((hour + 12) % 24) * HOUR + minute * 60_000;

export const site: Site = { name: 'Test', lat: 51.5, lon: 0, elevationM: 50, timeZone: 'UTC', bortle: 3 };

const CLEAR: Omit<HourWeather, 'time'> = {
  cloud: 0, cloudLow: 0, cloudMid: 0, cloudHigh: 0, cloudP10: 0, cloudP90: 5, clearChance: 1,
  visibilityM: 35_000, humidity: 60, tempC: 11, dewPointC: 4, windKmh: 7, gustKmh: 15, precipProb: 0,
  pwvMm: 8, jetKmh: 90, wind850Kmh: 30, temp850C: 2, temp500C: -22, aod: 0.06, dust: 0, pm25: 4,
};
export const OVERCAST = { cloud: 100, cloudLow: 100, cloudMid: 60, cloudP10: 95, cloudP90: 100, clearChance: 0 };

export const weather = (change: Partial<HourWeather> = {}): HourWeather => ({ time: at(0), ...CLEAR, ...change });

export const sky = (change: Partial<HourSky> = {}): HourSky => ({
  time: at(0), sunAlt: -50, moonAlt: -40, moonAz: 180, moonIllum: 0, moonPhaseAngle: 180, planetAlt: 45, ...change,
});

/** The Sun sinks and rises evenly around midnight UTC, crossing -12 at 18:00 and 06:00 by default. */
export function night(options: { lowestSun?: number; hour?: (h: HourSky) => Partial<HourSky>; change?: Partial<NightAstro> } = {}): NightAstro {
  const lowest = options.lowestSun ?? -54;
  const midnight = at(0);
  const crossing = (alt: number, side: 1 | -1) => (lowest < alt ? midnight + side * ((alt - lowest) / 7) * HOUR : null);
  const hours = Array.from({ length: 24 }, (_, i) => {
    const time = START + i * HOUR;
    const base = sky({ time, sunAlt: lowest + (7 * Math.abs(time - midnight)) / HOUR });
    return { ...base, ...options.hour?.(base) };
  });
  return {
    key: '2027-01-07', start: START, end: START + DAY,
    sunset: crossing(-0.8, -1), civilDusk: crossing(-6, -1), nauticalDusk: crossing(-12, -1), astroDusk: crossing(-18, -1),
    astroDawn: crossing(-18, 1), nauticalDawn: crossing(-12, 1), civilDawn: crossing(-6, 1), sunrise: crossing(-0.8, 1),
    darkest: lowest <= -18 ? 'astronomical' : lowest <= -12 ? 'nautical' : lowest <= -6 ? 'civil' : 'none',
    moon: { illumination: 0, phaseName: 'New Moon', phaseLongitude: 0, rise: null, set: null },
    hours,
    ...options.change,
  };
}

export const FULL_MOON = { moonAlt: 60, moonIllum: 1, moonPhaseAngle: 0 };
export const fullMoonNight = () => night({
  hour: () => FULL_MOON,
  change: { moon: { illumination: 0.99, phaseName: 'Full Moon', phaseLongitude: 180, rise: null, set: null } },
});

/** Weather for every hour of the fixture night, varied by UTC hour of day. */
export function forecast(vary: (utcHour: number) => Partial<HourWeather> = () => ({}), change: Partial<Forecast> = {}): Forecast {
  const hours = Array.from({ length: 24 }, (_, i) => {
    const time = START + i * HOUR;
    return weather({ ...vary(new Date(time).getUTCHours()), time });
  });
  return { fetchedAt: START, hours, outlook: [], missing: [], ...change };
}
