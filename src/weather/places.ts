import { looksLikeCoordinates, parseCoordinates, roundCoordinate } from './coordinates';
import { FAILURE_TEXT, ForecastError } from './errors';
import { getJson } from './http';
import { asNumber, asRecord, asText, asTimeZone } from './validate';

export interface Place {
  name: string;
  region: string;
  lat: number;
  lon: number;
  elevationM: number;
  timeZone: string;
}

/** The IANA zone and ground height for a position, as from browser geolocation. */
export async function zoneFor(
  lat: number, lon: number, signal?: AbortSignal,
): Promise<{ timeZone: string; elevationM: number }> {
  const query = new URLSearchParams({
    latitude: String(roundCoordinate(lat)), longitude: String(roundCoordinate(lon)), timezone: 'auto',
  });
  const body = asRecord(await getJson(`https://api.open-meteo.com/v1/forecast?${query}`, 'location', signal));
  const timeZone = asTimeZone(body?.timezone);
  if (!timeZone) throw new ForecastError('service', FAILURE_TEXT.service('location'));
  return { timeZone, elevationM: asNumber(body?.elevation, -500, 9000) ?? 0 };
}

function toPlace(value: unknown): Place | null {
  const r = asRecord(value);
  const name = asText(r?.name);
  const lat = asNumber(r?.latitude, -90, 90);
  const lon = asNumber(r?.longitude, -180, 180);
  const timeZone = asTimeZone(r?.timezone);
  if (!r || !name || lat === null || lon === null || !timeZone) return null;
  const region = [asText(r.admin1), asText(r.country)].filter((part) => part && part !== name).join(', ');
  return { name, region, lat, lon, elevationM: asNumber(r.elevation, -500, 9000) ?? 0, timeZone };
}

/** Finds places by name, or accepts typed coordinates such as "51.48, -0.1", which are rounded. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const text = query.trim();
  const typed = parseCoordinates(text);
  if (typed) {
    const lat = roundCoordinate(typed.lat);
    const lon = roundCoordinate(typed.lon);
    return [{ name: `${lat}, ${lon}`, region: 'Typed coordinates', lat, lon, ...(await zoneFor(lat, lon, signal)) }];
  }
  if (text.length < 2 || looksLikeCoordinates(text)) return [];
  const params = new URLSearchParams({ name: text, count: '8', language: 'en', format: 'json' });
  const body = asRecord(await getJson(`https://geocoding-api.open-meteo.com/v1/search?${params}`, 'place search', signal));
  // No match is reported by leaving `results` out.
  const results = Array.isArray(body?.results) ? body.results : [];
  return results.map(toPlace).filter((p) => p !== null);
}
