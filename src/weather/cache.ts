import type { Forecast, HourWeather, Site, SourceId } from '../shared/types';
import { HOUR } from '../shared/time';
import { roundCoordinate } from './coordinates';
import { readStored, writeStored } from './storage';
import { asNumber, asRecord } from './validate';

// Raise the version whenever Forecast changes shape, so that old entries are ignored.
const KEY = 'nightwatch:forecast:v1';
const MAX_SITES = 4;

const REQUIRED = ['time', 'cloud', 'cloudLow', 'cloudMid', 'cloudHigh'] as const;
const NULLABLE = [
  'cloudP10', 'cloudP90', 'clearChance', 'visibilityM', 'humidity', 'tempC', 'dewPointC', 'windKmh', 'gustKmh',
  'precipProb', 'pwvMm', 'jetKmh', 'wind850Kmh', 'temp850C', 'temp500C', 'aod', 'dust', 'pm25',
] as const satisfies readonly (keyof HourWeather)[];
const SOURCES: readonly unknown[] = ['forecast', 'ensemble', 'outlook', 'air'] satisfies SourceId[];

interface Entry {
  place: string;
  forecast: Forecast;
}

const placeKey = (site: Site) => `${roundCoordinate(site.lat)},${roundCoordinate(site.lon)}`;

function isHour(value: unknown): boolean {
  const h = asRecord(value);
  return h !== null && REQUIRED.every((k) => asNumber(h[k]) !== null)
    && NULLABLE.every((k) => h[k] === null || asNumber(h[k]) !== null);
}

function isOutlookPoint(value: unknown): boolean {
  const p = asRecord(value);
  return p !== null && [p.time, p.meanCloud, p.clearChance].every((v) => asNumber(v) !== null);
}

function isForecast(value: unknown): value is Forecast {
  const f = asRecord(value);
  return f !== null && asNumber(f.fetchedAt) !== null
    && Array.isArray(f.hours) && f.hours.length > 0 && f.hours.every(isHour)
    && Array.isArray(f.outlook) && f.outlook.every(isOutlookPoint)
    && Array.isArray(f.missing) && f.missing.every((m) => SOURCES.includes(m));
}

function readEntries(): Entry[] {
  const stored = readStored(KEY);
  if (!Array.isArray(stored)) return [];
  return stored.filter((e): e is Entry => typeof asRecord(e)?.place === 'string' && isForecast(asRecord(e)?.forecast));
}

export function readCached(site: Site): Forecast | null {
  return readEntries().find((e) => e.place === placeKey(site))?.forecast ?? null;
}

export function saveForecast(site: Site, forecast: Forecast): void {
  const place = placeKey(site);
  const latest = { place, forecast };
  const entries = [latest, ...readEntries().filter((e) => e.place !== place)].slice(0, MAX_SITES);
  if (!writeStored(KEY, entries)) writeStored(KEY, [latest]);
}

/** Over an hour old, or dated in the future because the clock was changed. */
export function isStale(forecast: Forecast, now: number): boolean {
  return Math.abs(now - forecast.fetchedAt) > HOUR;
}
