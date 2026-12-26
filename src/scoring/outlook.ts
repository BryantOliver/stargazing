import type { Forecast, NightAstro, OutlookNight, OutlookPoint, Site } from '../shared/types';
import { HOUR } from '../shared/time';
import { skyMagnitude } from './brightness';
import { darkFactor } from './factors';
import { GOALS } from './goals';
import { durationEffect, mean } from './math';
import { darkHours } from './slots';

/** Points are six hours apart, so one always lies within three hours of any moment they cover. */
const REACH = 3 * HOUR;
const BEST_HOURS = 4;

/** The outlook points that speak for a night's dark hours. Empty when it is out of range. */
export function outlookFor(astro: NightAstro, { outlook }: Forecast): OutlookPoint[] {
  const dark = darkHours(astro, 'general');
  const first = dark[0];
  const last = dark.at(-1);
  if (!first || !last) return [];
  const middle = (first.time + last.time) / 2;
  const inside = outlook.filter((p) => p.time >= first.time && p.time <= last.time);
  return inside.length > 0 ? inside : outlook.filter((p) => Math.abs(p.time - middle) <= REACH);
}

/** Chances for a night beyond the hourly forecast. Null when the outlook does not reach it. */
export function scoreOutlook(astro: NightAstro, forecast: Forecast, site: Site): OutlookNight | null {
  const points = outlookFor(astro, forecast);
  if (points.length === 0) return null;
  const dark = darkHours(astro, 'general');
  const clearChance = mean(points.map((p) => p.clearChance));
  // A night with a few moonless hours is a dark night, so only its darkest hours count.
  const darkness = mean(
    dark.map((h) => darkFactor(skyMagnitude(h, site.bortle), site, 'general')).sort((a, b) => b - a).slice(0, BEST_HOURS),
  );
  const length = dark.filter((h) => h.sunAlt <= GOALS.general.sunLimit).length;
  return {
    key: astro.key,
    astro,
    clearChance,
    meanCloud: mean(points.map((p) => p.meanCloud)),
    promise: Math.round(100 * clearChance * darkness * durationEffect(length)),
  };
}
