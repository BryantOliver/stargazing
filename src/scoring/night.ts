import type { Confidence, Forecast, Goal, HourSky, NightAstro, NightForecast, Site, Verdict } from '../shared/types';
import { HOUR } from '../shared/time';
import { ensembleMeanCloud } from './factors';
import { scoreHour } from './hour';
import { mean } from './math';
import { outlookFor } from './outlook';
import { CONFLICT, explain } from './reasons';
import { bestWindow, darkHours, sunLimitFor, type Slot } from './slots';

const MIN_COVERAGE = 0.75;
/** From here on a single model run says little, so a night without the ensemble is left to the outlook. */
const LONE_RUN_LIMIT = 240;
/** Without a usable window a night is poor, however good a stray hour looks. */
const NO_WINDOW_CAP = 34;

function verdictFor(score: number): Verdict {
  if (score >= 80) return 'excellent';
  if (score >= 60) return 'good';
  return score >= 35 ? 'fair' : 'poor';
}

/** Mean gap between the cloudiest and clearest tenth of forecasts, in points of cloud cover. */
function cloudSpread(slots: Slot[]): number | null {
  const gaps = slots.flatMap(({ weather: { cloudP10, cloudP90 } }) =>
    cloudP10 === null || cloudP90 === null ? [] : [cloudP90 - cloudP10]);
  return gaps.length > 0 ? mean(gaps) : null;
}

/** Mean gap between the main forecast and the ensemble, in points of cloud cover. */
function cloudGap(slots: Slot[]): number | null {
  const gaps = slots.flatMap(({ weather }) => {
    const ensemble = ensembleMeanCloud(weather);
    return ensemble === null ? [] : [Math.abs(weather.cloud - ensemble)];
  });
  return gaps.length > 0 ? mean(gaps) : null;
}

function confidenceFor(leadHours: number, spread: number | null, gap: number | null): Confidence {
  if (leadHours > LONE_RUN_LIMIT || (gap ?? 0) >= 60) return 'low';
  if (spread === null) {
    if (leadHours <= 36) return 'high';
    return leadHours <= 120 ? 'medium' : 'low';
  }
  if ((gap ?? 0) >= CONFLICT) return leadHours > 72 ? 'low' : 'medium';
  if (leadHours <= 72 && spread <= 40) return 'high';
  if ((leadHours > 168 && spread > 40) || (leadHours > 36 && spread > 80)) return 'low';
  return 'medium';
}

/** The sample at the start of the current hour may show a Moon that has set since. */
function skyFrom(hour: HourSky, { moon }: NightAstro, now: number): HourSky {
  const hasSet = moon.set !== null && moon.set >= hour.time && moon.set <= now && now < hour.time + HOUR;
  return hasSet ? { ...hour, moonAlt: Math.min(hour.moonAlt, -1) } : hour;
}

/** Null when the hourly forecast does not reach the dark hours still to come, or the outlook serves them better. */
export function scoreNight(
  astro: NightAstro, forecast: Forecast, site: Site, goal: Goal, now: number,
): NightForecast | null {
  const weatherAt = new Map(forecast.hours.map((h) => [h.time, h]));
  const sunLimit = sunLimitFor(astro, goal);
  const slots = astro.hours.map((h) => skyFrom(h, astro, now)).flatMap((sky): Slot[] => {
    const weather = weatherAt.get(sky.time);
    if (!weather) return [];
    const leadHours = Math.max(0, (sky.time - forecast.fetchedAt) / HOUR);
    const score = scoreHour(weather, sky, site, goal, leadHours);
    return [{ time: sky.time, sky, weather, score: { ...score, usable: score.usable && sky.sunAlt <= sunLimit } }];
  });
  const ahead = (h: { time: number }) => h.time + HOUR > now;
  const dark = new Set(darkHours(astro, goal).filter(ahead).map((h) => h.time));
  const darkSlots = slots.filter((s) => dark.has(s.time));
  if (slots.length === 0 || darkSlots.length < MIN_COVERAGE * dark.size) return null;

  const first = darkSlots[0];
  const loneRun = darkSlots.filter((s) => s.weather.clearChance === null).length > darkSlots.length / 2;
  if (first && loneRun && first.time - forecast.fetchedAt > LONE_RUN_LIMIT * HOUR && outlookFor(astro, forecast).length > 0) {
    return null;
  }

  const window = bestWindow(slots.filter(ahead), astro, goal, now);
  const judged = window?.slots ?? darkSlots;
  const score = Math.round(window?.value ?? Math.min(NO_WINDOW_CAP, Math.max(0, ...darkSlots.map((s) => s.score.score))));
  const leadHours = Math.max(0, ((judged[0]?.time ?? now) - forecast.fetchedAt) / HOUR);
  const spread = cloudSpread(judged);
  const gap = cloudGap(judged);
  const confidence = confidenceFor(leadHours, spread, gap);

  return {
    key: astro.key,
    astro,
    weather: slots.map((s) => s.weather),
    hours: slots.map((s) => s.score),
    score,
    verdict: verdictFor(score),
    confidence,
    window: window && { start: window.start, end: window.end, score: Math.round(window.quality) },
    reasons: explain({ astro, site, goal, window, darkSlots, confidence, leadHours, spread, gap }),
  };
}
