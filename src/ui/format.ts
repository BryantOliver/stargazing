import { DAY, dateKey } from '../shared/time';

const cache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const id = timeZone + JSON.stringify(options);
  let f = cache.get(id);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { timeZone, ...options });
    cache.set(id, f);
  }
  return f;
}

export const clock = (time: number, timeZone: string): string =>
  formatter(timeZone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(time);

/** Names the morning when a time falls after midnight, since "Saturday night, 03:00" is really Sunday. */
export function morningOf(time: number, nightKey: string, timeZone: string): string | null {
  const date = dateKey(time, timeZone);
  return date === nightKey ? null : `early on ${longDate(date)}`;
}

/** Axis label: the hour alone, or the full time in zones that are not a whole number of hours from UTC. */
export function hourOf(time: number, timeZone: string): string {
  const text = clock(time, timeZone);
  return text.endsWith(':00') ? text.slice(0, 2) : text;
}

const keyTime = (key: string) => Date.parse(`${key}T12:00:00Z`);

export const weekday = (key: string): string => formatter('UTC', { weekday: 'short' }).format(keyTime(key));
export const dayOfMonth = (key: string): string => String(Number(key.slice(8)));
export const shortDate = (key: string): string => formatter('UTC', { day: 'numeric', month: 'short' }).format(keyTime(key));
export const longDate = (key: string): string =>
  formatter('UTC', { weekday: 'long', day: 'numeric', month: 'long' }).format(keyTime(key));

export function nightName(key: string, todayKey: string): string {
  const days = Math.round((keyTime(key) - keyTime(todayKey)) / DAY);
  if (days === 0) return 'Tonight';
  if (days === 1) return 'Tomorrow night';
  return `${longDate(key)}`;
}

export function daysAway(key: string, todayKey: string): string {
  const days = Math.round((keyTime(key) - keyTime(todayKey)) / DAY);
  if (days <= 0) return 'Tonight';
  return days === 1 ? 'Tomorrow' : `In ${days} days`;
}

export function ago(time: number, now: number): string {
  const minutes = Math.round((now - time) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h ago` : `${Math.round(hours / 24)} days ago`;
}
