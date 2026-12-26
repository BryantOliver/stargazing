/** Responses and stored data are untrusted: these turn anything unexpected into null. */

export type Json = Record<string, unknown>;

export function asRecord(value: unknown): Json | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : null;
}

export function asNumber(value: unknown, min = -Infinity, max = Infinity): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

export function asText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

export function asTimeZone(value: unknown): string | null {
  const zone = asText(value);
  if (!zone) return null;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return zone;
  } catch {
    return null;
  }
}

export interface Series {
  times: (number | null)[];
  column: (name: string) => unknown[];
  names: string[];
}

/** Reads an Open-Meteo hourly block. Times become epoch ms, or null unless on a whole UTC hour. */
export function readSeries(body: unknown): Series | null {
  const hourly = asRecord(asRecord(body)?.hourly);
  if (!hourly || !Array.isArray(hourly.time)) return null;
  return {
    times: hourly.time.map((t) => {
      const seconds = asNumber(t, 0);
      return seconds !== null && seconds % 3600 === 0 ? seconds * 1000 : null;
    }),
    // A column whose length differs from the times cannot be aligned, so it counts as absent.
    column: (name) => {
      const values = hourly[name];
      return Array.isArray(values) && values.length === (hourly.time as unknown[]).length ? values : [];
    },
    names: Object.keys(hourly),
  };
}
