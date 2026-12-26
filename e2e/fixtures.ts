import { test as base, expect, type Page, type Route } from '@playwright/test';

export const NOW = Date.parse('2026-12-28T15:00:00Z');
const HOUR = 3_600_000;
const DAY_START = Date.parse('2026-12-28T00:00:00Z');

export const SITE = { name: 'Testbridge', lat: 51.48, lon: 0, elevationM: 20, timeZone: 'Europe/London', bortle: 4 };

/** Clear from 20:00 on the 29th until dawn on the 30th; overcast at every other time. */
const CLEAR = [Date.parse('2026-12-29T20:00:00Z'), Date.parse('2026-12-30T08:00:00Z')] as const;
const cloudAt = (time: number) => (time >= CLEAR[0] && time < CLEAR[1] ? 0 : 100);

/** Made-up elements in the shape of the station's orbit, dated so that they are fresh. */
const STATION = {
  OBJECT_NAME: 'ISS (ZARYA)', OBJECT_ID: '1998-067A', EPOCH: '2026-12-28T04:00:00.000000', MEAN_MOTION: 15.5, ECCENTRICITY: 0.0007,
  INCLINATION: 51.63, RA_OF_ASC_NODE: 72, ARG_OF_PERICENTER: 167, MEAN_ANOMALY: 193, EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U',
  NORAD_CAT_ID: 25544, ELEMENT_SET_NO: 999, REV_AT_EPOCH: 60144, BSTAR: 0.0002, MEAN_MOTION_DOT: 0.0001, MEAN_MOTION_DDOT: 0,
};

const FIXED: Record<string, number> = {
  visibility: 40_000, relative_humidity_2m: 60, dew_point_2m: -2, temperature_2m: 4, wind_speed_10m: 6, wind_gusts_10m: 12,
  precipitation_probability: 0, total_column_integrated_water_vapour: 7, wind_speed_250hPa: 60, wind_speed_850hPa: 20,
  temperature_850hPa: -2, temperature_500hPa: -26, aerosol_optical_depth: 0.06, dust: 0, pm2_5: 4,
};

function weather(route: Route) {
  const url = new URL(route.request().url());
  const long = url.searchParams.get('models') === 'gfs05';
  const step = long ? 6 : 1;
  const times = Array.from({ length: long ? 140 : 384 }, (_, i) => DAY_START + i * step * HOUR);
  const hourly: Record<string, number[]> = { time: times.map((t) => t / 1000) };
  for (const name of (url.searchParams.get('hourly') ?? '').split(',')) {
    hourly[name] = times.map((t) => (name.startsWith('cloud_cover') ? cloudAt(t) : FIXED[name] ?? 0));
  }
  if (url.hostname.startsWith('ensemble')) {
    for (let m = 1; m <= 30; m++) hourly[`cloud_cover_member${String(m).padStart(2, '0')}`] = times.map(cloudAt);
  }
  return route.fulfill({ json: { utc_offset_seconds: 0, timezone: 'Europe/London', elevation: 20, hourly } });
}

export async function mockNetwork(page: Page) {
  await page.route(/^https:\/\//, (route) => {
    const { hostname } = new URL(route.request().url());
    if (hostname === 'geocoding-api.open-meteo.com') {
      return route.fulfill({ json: { results: [{ id: 1, name: 'Testbridge', admin1: 'Kent', country: 'United Kingdom', latitude: 51.48, longitude: 0, elevation: 20, timezone: 'Europe/London' }] } });
    }
    if (hostname.endsWith('open-meteo.com')) return weather(route);
    if (hostname === 'services.swpc.noaa.gov') {
      return route.fulfill({ json: Array.from({ length: 24 }, (_, i) => ({ time_tag: new Date(DAY_START + i * 3 * HOUR).toISOString().slice(0, 19), kp: 2, observed: 'predicted', noaa_scale: null })) });
    }
    if (hostname === 'celestrak.org') return route.fulfill({ json: [STATION] });
    return route.abort();
  });
}

export const test = base.extend<{ problems: string[] }>({
  problems: [async ({ page }, use) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => {
      // Aborted requests are part of the outage tests; everything else is a defect.
      if (m.type() === 'error' && !m.text().includes('Failed to load resource')) problems.push(m.text());
    });
    await page.clock.setFixedTime(NOW);
    await mockNetwork(page);
    await use(problems);
    expect(problems).toEqual([]);
  }, { auto: true }],
});

export async function openWithSite(page: Page, site = SITE) {
  await page.addInitScript((saved) => {
    if (!localStorage.getItem('nightwatch.settings.v1')) {
      localStorage.setItem('nightwatch.settings.v1', JSON.stringify({ site: saved, goal: 'general', redLight: false }));
    }
  }, site);
  await page.goto('/');
}

export { expect };
