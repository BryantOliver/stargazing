import type { Forecast, HourWeather, OutlookPoint, Site, SourceId } from '../shared/types';
import { saveForecast } from './cache';
import { roundCoordinate } from './coordinates';
import { FAILURE_TEXT, ForecastError } from './errors';
import { getJson } from './http';
import { asNumber, readSeries } from './validate';

type Detail = Exclude<
  keyof HourWeather,
  'time' | 'cloud' | 'cloudLow' | 'cloudMid' | 'cloudHigh' | 'cloudP10' | 'cloudP90' | 'clearChance' | 'aod' | 'dust' | 'pm25'
>;
type Column = readonly [name: string, min: number, max: number];

const DETAILS: Record<Detail, Column> = {
  visibilityM: ['visibility', 0, 1e6],
  humidity: ['relative_humidity_2m', 0, 100],
  tempC: ['temperature_2m', -100, 70],
  dewPointC: ['dew_point_2m', -120, 50],
  windKmh: ['wind_speed_10m', 0, 500],
  gustKmh: ['wind_gusts_10m', 0, 600],
  precipProb: ['precipitation_probability', 0, 100],
  pwvMm: ['total_column_integrated_water_vapour', 0, 150],
  jetKmh: ['wind_speed_250hPa', 0, 700],
  wind850Kmh: ['wind_speed_850hPa', 0, 500],
  temp850C: ['temperature_850hPa', -100, 70],
  temp500C: ['temperature_500hPa', -100, 40],
};
const AIR: Record<'aod' | 'dust' | 'pm25', Column> = {
  aod: ['aerosol_optical_depth', 0, 20],
  dust: ['dust', 0, 1e5],
  pm25: ['pm2_5', 0, 1e5],
};
const CLOUDS = ['cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high'] as const;
const CLEAR_BELOW = 30;
const MIN_MEMBERS = 10;

function url(host: string, path: string, site: Site, params: Record<string, string>): string {
  const query = new URLSearchParams({
    latitude: String(roundCoordinate(site.lat)),
    longitude: String(roundCoordinate(site.lon)),
    // Without a timezone the rows start at 00:00 GMT. With timezone=auto the rows start at local midnight,
    // which is off the whole UTC hour in zones such as Kathmandu.
    timeformat: 'unixtime',
    ...params,
  });
  return `https://${host}.open-meteo.com/v1/${path}?${query}`;
}

function requests(site: Site): Record<SourceId, string> {
  const names = (columns: Record<string, Column>) => Object.values(columns).map(([name]) => name);
  return {
    forecast: url('api', 'forecast', site, {
      hourly: [...CLOUDS, ...names(DETAILS)].join(','), forecast_days: '16',
      // The rows start at 00:00 GMT, which can be the middle of the site's night.
      past_days: '1',
    }),
    ensemble: url('ensemble-api', 'ensemble', site, {
      hourly: 'cloud_cover', models: 'ecmwf_ifs025', forecast_days: '16',
    }),
    outlook: url('ensemble-api', 'ensemble', site, {
      hourly: 'cloud_cover', models: 'gfs05', forecast_days: '35', temporal_resolution: 'hourly_6',
    }),
    air: url('air-quality-api', 'air-quality', site, {
      hourly: names(AIR).join(','), forecast_days: '7', past_days: '1',
    }),
  };
}

function parseHours(body: unknown): HourWeather[] {
  const series = readSeries(body);
  if (!series) return [];
  const clouds = CLOUDS.map(series.column);
  const details = Object.entries(DETAILS).map(([key, [name, min, max]]) => ({ key, min, max, values: series.column(name) }));
  const hours: HourWeather[] = [];
  series.times.forEach((time, i) => {
    const [cloud, cloudLow, cloudMid, cloudHigh] = clouds.map((c) => asNumber(c[i], 0, 100));
    // Guessing a missing layer would mislead, so an hour needs all four cloud values.
    if (time === null || cloud == null || cloudLow == null || cloudMid == null || cloudHigh == null) return;
    if (time <= (hours.at(-1)?.time ?? -1)) return;
    const detail = Object.fromEntries(details.map((d) => [d.key, asNumber(d.values[i], d.min, d.max)]));
    hours.push({
      time, cloud, cloudLow, cloudMid, cloudHigh,
      ...(detail as Record<Detail, number | null>),
      cloudP10: null, cloudP90: null, clearChance: null, aod: null, dust: null, pm25: null,
    });
  });
  return hours;
}

/** Total cloud from every ensemble member, by time. Times with too few members are left out. */
function parseMembers(body: unknown): Map<number, number[]> {
  const byTime = new Map<number, number[]>();
  const series = readSeries(body);
  if (!series) return byTime;
  const members = series.names.filter((n) => /^cloud_cover(_member\d+)?$/.test(n)).map(series.column);
  series.times.forEach((time, i) => {
    if (time === null) return;
    const values = members.map((m) => asNumber(m[i], 0, 100)).filter((v) => v !== null);
    if (values.length >= MIN_MEMBERS) byTime.set(time, values);
  });
  return byTime;
}

function parseAir(body: unknown): Map<number, Pick<HourWeather, 'aod' | 'dust' | 'pm25'>> {
  const byTime = new Map<number, Pick<HourWeather, 'aod' | 'dust' | 'pm25'>>();
  const series = readSeries(body);
  if (!series) return byTime;
  const read = ([name, min, max]: Column, i: number) => asNumber(series.column(name)[i], min, max);
  series.times.forEach((time, i) => {
    const row = { aod: read(AIR.aod, i), dust: read(AIR.dust, i), pm25: read(AIR.pm25, i) };
    if (time !== null && Object.values(row).some((v) => v !== null)) byTime.set(time, row);
  });
  return byTime;
}

function percentile(sorted: number[], p: number): number {
  const at = p * (sorted.length - 1);
  const low = sorted[Math.floor(at)] ?? 0;
  const high = sorted[Math.ceil(at)] ?? low;
  return low + (high - low) * (at - Math.floor(at));
}

const share = (values: number[]) => values.filter((v) => v < CLEAR_BELOW).length / values.length;

function spread(members: number[] | undefined, mainModel: number) {
  if (!members) return { cloudP10: null, cloudP90: null, clearChance: null };
  const all = [...members, mainModel].sort((a, b) => a - b);
  return { cloudP10: percentile(all, 0.1), cloudP90: percentile(all, 0.9), clearChance: share(all) };
}

function toOutlook(members: Map<number, number[]>): OutlookPoint[] {
  return [...members]
    .map(([time, values]) => ({
      time,
      meanCloud: values.reduce((a, b) => a + b, 0) / values.length,
      clearChance: share(values),
    }))
    .sort((a, b) => a.time - b.time);
}

/**
 * `cloud` stays exactly as the main model gave it. The spread between forecasts goes into cloudP10,
 * cloudP90 and clearChance, and only the scoring blends the two.
 */
export async function loadForecast(site: Site, signal?: AbortSignal): Promise<Forecast> {
  const urls = requests(site);
  const group = new AbortController();
  const linked = signal ? AbortSignal.any([signal, group.signal]) : group.signal;
  const optional = async <K, V>(source: SourceId, parse: (body: unknown) => Map<K, V>): Promise<Map<K, V>> => {
    try {
      return parse(await getJson(urls[source], 'weather', linked));
    } catch {
      signal?.throwIfAborted();
      return new Map();
    }
  };

  try {
    const [main, ensemble, outlook, air] = await Promise.all([
      getJson(urls.forecast, 'weather', linked).then(parseHours),
      optional('ensemble', parseMembers),
      optional('outlook', parseMembers),
      optional('air', parseAir),
    ]);
    signal?.throwIfAborted();
    if (main.length === 0) throw new ForecastError('service', FAILURE_TEXT.service('weather'));

    const missing: SourceId[] = [];
    if (ensemble.size === 0) missing.push('ensemble');
    if (outlook.size === 0) missing.push('outlook');
    if (air.size === 0) missing.push('air');
    const forecast: Forecast = {
      fetchedAt: Date.now(),
      hours: main.map((h) => ({ ...h, ...spread(ensemble.get(h.time), h.cloud), ...air.get(h.time) })),
      outlook: toOutlook(outlook),
      missing,
    };
    saveForecast(site, forecast);
    return forecast;
  } catch (error) {
    group.abort();
    throw error;
  }
}
