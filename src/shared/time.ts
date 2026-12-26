/** Calendar arithmetic in the observing site's zone, which may differ from the browser's. */

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

const formatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

function offsetAt(time: number, timeZone: string): number {
  const p: Record<string, number> = {};
  for (const { type, value } of partsFormatter(timeZone).formatToParts(time)) p[type] = Number(value);
  const wall = Date.UTC(p.year ?? 0, (p.month ?? 1) - 1, p.day, p.hour, p.minute, p.second);
  return wall - Math.floor(time / 1000) * 1000;
}

/** YYYY-MM-DD in the zone. */
export function dateKey(time: number, timeZone: string): string {
  return new Date(time + offsetAt(time, timeZone)).toISOString().slice(0, 10);
}

/** The instant at which the zone's wall clock reads the given hour on the given date. */
export function zonedTime(key: string, hour: number, timeZone: string): number {
  const wall = Date.parse(`${key}T00:00:00Z`) + hour * HOUR;
  const first = wall - offsetAt(wall, timeZone);
  return wall - offsetAt(first, timeZone);
}

export function addDays(key: string, days: number): string {
  return new Date(Date.parse(`${key}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

/** The evening a moment belongs to: before local noon, it is still last night. */
export function nightKey(time: number, timeZone: string): string {
  const today = dateKey(time, timeZone);
  return time < zonedTime(today, 12, timeZone) ? addDays(today, -1) : today;
}
