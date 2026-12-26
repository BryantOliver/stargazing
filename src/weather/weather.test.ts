import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Site } from '../shared/types';
import { HOUR } from '../shared/time';
import { ForecastError, isStale, loadForecast, loadIssElements, loadKp, readCached, searchPlaces, zoneFor } from './index';

const T0 = Date.UTC(2026, 11, 25);
const site: Site = { name: 'Test', lat: 51.47812, lon: -0.00153, elevationM: 40, timeZone: 'Europe/London', bortle: 8 };

type Reply = Response | Error;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const times = (n: number, step = 3600) => Array.from({ length: n }, (_, i) => T0 / 1000 + i * step);
const mainBody = (change: Record<string, unknown> = {}) => ({
  hourly: {
    time: times(4),
    cloud_cover: [10, 0, 80, null], cloud_cover_low: [0, 0, 80, null],
    cloud_cover_mid: [10, 0, 0, null], cloud_cover_high: [0, 0, 0, null],
    temperature_2m: [5, null, 0, null], visibility: [20_000, -5, 'far', null], wind_speed_250hPa: [81.6, 90, 95, null],
    ...change,
  },
});
const members = (n: number, step = 3600) => ({
  hourly: {
    time: times(3, step),
    cloud_cover: [0, 50, null],
    ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`cloud_cover_member${String(i + 1).padStart(2, '0')}`, [i < n / 2 ? 0 : 100, 50, null]])),
  },
});
const airBody = { hourly: { time: times(3), aerosol_optical_depth: [0.1, null, 0], dust: [0, null, 3], pm2_5: [4, null, 5] } };

let calls: string[];
let store: Map<string, string>;
let replies: Record<'main' | 'ensemble' | 'outlook' | 'air' | 'other', () => Reply | Promise<Reply>>;

beforeEach(() => {
  calls = [];
  store = new Map();
  replies = {
    main: () => json(mainBody()), ensemble: () => json(members(50)), outlook: () => json(members(30, 21_600)),
    air: () => json(airBody), other: () => json({}),
  };
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push(url);
    init?.signal?.throwIfAborted();
    const kind = url.includes('air-quality') ? 'air' : url.includes('gfs05') ? 'outlook'
      : url.includes('ecmwf') ? 'ensemble' : url.includes('/v1/forecast?') && url.includes('hourly') ? 'main' : 'other';
    const reply = await replies[kind]();
    if (reply instanceof Error) throw reply;
    return reply;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('loadForecast', () => {
  it('merges the four sources on whole UTC hours, and keeps missing values as null', async () => {
    const f = await loadForecast(site);
    expect(f.missing).toEqual([]);
    expect(f.hours.map((h) => h.time)).toEqual([T0, T0 + HOUR, T0 + 2 * HOUR]);
    expect(f.hours[0]).toMatchObject({ cloud: 10, tempC: 5, visibilityM: 20_000, jetKmh: 81.6, aod: 0.1, humidity: null });
    expect(f.hours[1]).toMatchObject({ cloud: 0, tempC: null, visibilityM: null, aod: null });
    expect(f.hours[1]?.clearChance).toBeCloseTo(1 / 52);
    expect(f.hours[2]).toMatchObject({ tempC: 0, visibilityM: null, aod: 0, cloudP10: null, clearChance: null });
    expect(f.hours[0]?.cloudP10).toBe(0);
    expect(f.hours[0]?.cloudP90).toBe(100);
    expect(f.hours[0]?.clearChance).toBeCloseTo(27 / 52);
    expect(f.outlook.map((p) => p.time)).toEqual([T0, T0 + 6 * HOUR]);
    expect(f.outlook[0]?.meanCloud).toBeCloseTo(1500 / 31);
  });

  it('asks for yesterday too, so that the hours before midnight GMT keep their haze', async () => {
    await loadForecast(site);
    const past = calls.filter((c) => new URL(c).searchParams.get('past_days') === '1');
    expect(past.map((c) => new URL(c).hostname).sort()).toEqual(['air-quality-api.open-meteo.com', 'api.open-meteo.com']);
  });

  it('sends rounded coordinates only', async () => {
    await loadForecast(site);
    expect(calls).toHaveLength(4);
    for (const call of calls) {
      const query = new URL(call).searchParams;
      expect([query.get('latitude'), query.get('longitude')]).toEqual(['51.48', '0']);
    }
  });

  it('carries on without the optional sources, and names them', async () => {
    replies.ensemble = () => json({}, 500);
    replies.outlook = () => new TypeError('network');
    replies.air = () => new Response('<html>');
    const f = await loadForecast(site);
    expect(f.missing).toEqual(['ensemble', 'outlook', 'air']);
    expect(f.hours[0]).toMatchObject({ cloudP10: null, clearChance: null, aod: null });
    expect(f.outlook).toEqual([]);
  });

  it.each([
    ['offline', () => new TypeError('Failed to fetch')],
    ['rate-limited', () => json({ error: true }, 429)],
    ['service', () => json({}, 503)],
    ['service', () => new Response('not json')],
    ['service', () => json({ hourly: { time: 'soon' } })],
    ['service', () => json(mainBody({ cloud_cover: [1] }))],
    ['service', () => json(null)],
  ] as [string, () => Reply][])('reports a failed main forecast as %s', async (kind, reply) => {
    replies.main = reply;
    const error = await loadForecast(site).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ForecastError);
    expect(error).toMatchObject({ kind });
    expect(readCached(site)).toBeNull();
  });

  it('rejects an abort as an abort, even when only an optional source is waiting', async () => {
    const controller = new AbortController();
    replies.air = () => {
      controller.abort();
      return new TypeError('stopped');
    };
    await expect(loadForecast(site, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(readCached(site)).toBeNull();
    await expect(loadForecast(site, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('drops rows off the whole hour, repeated or out of order', async () => {
    const [a = 0, b = 0] = times(2);
    replies.main = () => json(mainBody({ time: [a, a + 900, b, a], cloud_cover: [1, 2, 3, 4], cloud_cover_low: [0, 0, 0, 0], cloud_cover_mid: [0, 0, 0, 0], cloud_cover_high: [0, 0, 0, 0] }));
    expect((await loadForecast(site)).hours.map((h) => h.cloud)).toEqual([1, 3]);
  });
});

describe('cache', () => {
  it('returns the saved forecast for the same rounded place only', async () => {
    const f = await loadForecast(site);
    expect(readCached({ ...site, lat: 51.4799 })).toEqual(f);
    expect(readCached({ ...site, lat: 52 })).toBeNull();
    expect(isStale(f, f.fetchedAt + HOUR)).toBe(false);
    expect(isStale(f, f.fetchedAt + HOUR + 1)).toBe(true);
  });

  it('keeps only the few latest sites', async () => {
    for (let lat = 1; lat <= 6; lat++) await loadForecast({ ...site, lat });
    expect(readCached({ ...site, lat: 2 })).toBeNull();
    expect(readCached({ ...site, lat: 3 })).not.toBeNull();
  });

  it('ignores corrupt or outdated entries', async () => {
    await loadForecast(site);
    const [key = '', saved = ''] = [...store][0] ?? [];
    for (const bad of ['{', '[]', '[null]', '{"a":1}', saved.replaceAll('"cloudLow"', '"lowCloud"')]) {
      store.set(key, bad);
      expect(readCached(site)).toBeNull();
    }
  });

  it('works when storage is blocked or full', async () => {
    const blocked = () => { throw new Error('denied'); };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect((await loadForecast(site)).hours).toHaveLength(3);
    expect(readCached(site)).toBeNull();
  });
});

describe('places', () => {
  const greenwich = { name: 'Greenwich', latitude: 51.48, longitude: 0, elevation: 20, timezone: 'Europe/London', admin1: 'England', country: 'United Kingdom' };

  it('reads search results, and skips malformed ones', async () => {
    replies.other = () => json({ results: [greenwich, { name: 'No position' }, { ...greenwich, timezone: 'Mars/Base' }, null] });
    expect(await searchPlaces('Greenwich')).toEqual([
      { name: 'Greenwich', region: 'England, United Kingdom', lat: 51.48, lon: 0, elevationM: 20, timeZone: 'Europe/London' },
    ]);
    replies.other = () => json({ generationtime_ms: 1 });
    expect(await searchPlaces('zzxxqq')).toEqual([]);
    expect(await searchPlaces(' ')).toEqual([]);
  });

  it.each([['51.48, -0.1', 51.48, -0.1], ['33.9 S 18.4 E', -33.9, 18.4], ['51.48N, 0.1W', 51.48, -0.1]])('accepts typed coordinates %s', async (typed, lat, lon) => {
    replies.other = () => json({ timezone: 'Europe/London', elevation: 12 });
    expect(await searchPlaces(typed)).toEqual([expect.objectContaining({ lat, lon, elevationM: 12, timeZone: 'Europe/London' })]);
    expect(calls[0]).toContain('timezone=auto');
  });

  it('rounds typed coordinates before using them, and reads degrees, minutes and seconds', async () => {
    replies.other = () => json({ timezone: 'Europe/London', elevation: 12 });
    for (const typed of ['51.477812, -0.001475', '51°28\'40.1"N 0°0\'5.3"W', '51° 28′ 40″ N, 0° 0′ 5″ W', '51 28 40 N 0 0 5 W', '51 28.668 N 0 0.09 W']) {
      expect(await searchPlaces(typed)).toEqual([expect.objectContaining({ name: '51.48, 0', lat: 51.48, lon: 0 })]);
    }
    for (const call of calls) expect(call).toContain('latitude=51.48&longitude=0&');
  });

  it.each([
    '51.477812', '-0.0015', '51.4', '51', '51,477812', '51.477812,', '51.477812, -', '51.4778N', 'N51.4778 W0.0015', 'N 51 28 40',
    '51 28 40', '51 28 40 N', '51 28 40 N 0', '51:28:40', '51°', '51º28', '51° 28′ 40″', '51d28m40s', '51 deg 28 min', 'lat 51.4778',
    'home 51.477812 -0.0015', 'https://maps.example/@51.4778,-0.0015,15z', '95, 10', '9C3XFXHX+4C', '−51.4778',
  ])('sends nothing anywhere for coordinate-like text: %s', async (typed) => {
    expect(await searchPlaces(typed)).toEqual([]);
    expect(calls).toEqual([]);
  });

  it.each(['80302', '80302-1234', 'SW1A', 'SW1A 1AA', 'N1 9GU', 'E1 1EW', '00-950', '123 45', '1770', '100 Mile House', 'Weston', 'St. Ives', 'Sens'])('still searches for %s', async (typed) => {
    await searchPlaces(typed);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('geocoding-api');
  });

  it('rejects an unusable zone', async () => {
    await expect(zoneFor(51.5, 0)).rejects.toBeInstanceOf(ForecastError);
  });
});

describe('aurora', () => {
  const expected = [{ time: Date.UTC(2026, 11, 25, 21), kp: 1 }, { time: Date.UTC(2026, 11, 26), kp: 2.33 }, { time: Date.UTC(2026, 11, 26, 3), kp: 5 }];

  it('reads the current format as UTC, with the current day but not measured values', async () => {
    replies.other = () => json([
      { time_tag: '2026-12-25T00:00:00', kp: 1, observed: 'observed', noaa_scale: null },
      { time_tag: '2026-12-25T21:00:00', kp: 1, observed: 'estimated', noaa_scale: null },
      { time_tag: '2026-12-26T00:00:00', kp: 2.33, observed: 'predicted', noaa_scale: null },
      { time_tag: '2026-12-26T03:00:00', kp: 5, observed: 'predicted', noaa_scale: 'G1' },
      { time_tag: '2026-12-26T06:00:00', kp: null, observed: 'predicted' },
      { time_tag: 'later', kp: 2, observed: 'predicted' }, null,
    ]);
    expect(await loadKp()).toEqual(expected);
  });

  it('reads the older header-row format', async () => {
    replies.other = () => json([
      ['time_tag', 'kp', 'observed', 'noaa_scale'],
      ['2026-12-25 00:00:00', '1.00', 'observed', null],
      ['2026-12-25 21:00:00', '1.00', 'estimated', null],
      ['2026-12-26 00:00:00', '2.33', 'predicted', null],
      ['2026-12-26 03:00:00', '5.00', 'predicted', 'G1'],
      ['2026-12-26 06:00:00', '', 'predicted', null],
    ]);
    expect(await loadKp()).toEqual(expected);
  });

  it('returns nothing for an unexpected shape', async () => {
    expect(await loadKp()).toEqual([]);
  });
});

describe('space station', () => {
  const elements = { OBJECT_NAME: 'ISS (ZARYA)', EPOCH: '2026-12-25T04:00:00', MEAN_MOTION: 15.49 };

  it('asks at most once in six hours, then falls back to recent elements when the service fails', async () => {
    vi.useFakeTimers({ now: T0, toFake: ['Date'] });
    replies.other = () => json([elements]);
    expect(await loadIssElements()).toEqual(elements);
    vi.setSystemTime(T0 + 5 * HOUR);
    await loadIssElements();
    expect(calls).toHaveLength(1);
    replies.other = () => json({}, 503);
    vi.setSystemTime(T0 + 7 * HOUR);
    expect(await loadIssElements()).toEqual(elements);
    expect(calls).toHaveLength(2);
    vi.setSystemTime(T0 + 80 * HOUR);
    await expect(loadIssElements()).rejects.toBeInstanceOf(ForecastError);
  });

  it('rejects an answer without elements', async () => {
    replies.other = () => new Response('No GP data found');
    await expect(loadIssElements()).rejects.toMatchObject({ kind: 'service' });
  });
});
