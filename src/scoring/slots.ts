import type { Goal, HourScore, HourSky, HourWeather, NightAstro } from '../shared/types';
import { HOUR } from '../shared/time';
import { GOALS } from './goals';
import { MOSTLY_CLEAR } from './hour';
import { durationEffect, mean } from './math';

const MIN_WINDOW = HOUR / 2;
const NEARLY_AS_GOOD = 0.85;

/** One hour of the night with everything known about it. It stands for the hour that starts at `time`. */
export interface Slot {
  time: number;
  sky: HourSky;
  weather: HourWeather;
  score: HourScore;
}

export interface Window {
  start: number;
  end: number;
  slots: Slot[];
  /** Mean hour score, 0-100. */
  quality: number;
  /** Quality of the best stretch after the duration effect: this is the night's score. */
  value: number;
}

/** Faint objects need full darkness, wherever the night offers at least this many hours of it. */
const MIN_FULLY_DARK_HOURS = 2;
const FULLY_DARK = -18;

function wantsFullDarkness(astro: NightAstro, goal: Goal): boolean {
  return goal === 'deep-sky' && astro.hours.filter((h) => h.sunAlt <= FULLY_DARK).length >= MIN_FULLY_DARK_HOURS;
}

/** The Sun altitude below which an hour of this particular night counts as dark. */
export function sunLimitFor(astro: NightAstro, goal: Goal): number {
  return wantsFullDarkness(astro, goal) ? FULLY_DARK : GOALS[goal].sunLimit;
}

/** Hours dark enough for the goal or, when there are none, the three with the lowest Sun. */
export function darkHours(astro: NightAstro, goal: Goal): HourSky[] {
  const limit = sunLimitFor(astro, goal);
  const dark = astro.hours.filter((h) => h.sunAlt <= limit);
  if (dark.length > 0) return dark;
  return [...astro.hours].sort((a, b) => a.sunAlt - b.sunAlt).slice(0, 3).sort((a, b) => a.time - b.time);
}

/** When the last dark hour of the night is over, and attention can turn to the next evening. */
export function lastDarkEnd(astro: NightAstro, goal: Goal): number {
  const last = darkHours(astro, goal).at(-1);
  return last ? last.time + HOUR : astro.end;
}

/** The exact instants matching the Sun limit. Null at either end means it is already, or still, dark. */
export function darkLimits(astro: NightAstro, goal: Goal): { dusk: number | null; dawn: number | null } {
  if (goal === 'planets') return { dusk: astro.civilDusk, dawn: astro.civilDawn };
  return wantsFullDarkness(astro, goal)
    ? { dusk: astro.astroDusk, dawn: astro.astroDawn }
    : { dusk: astro.nauticalDusk, dawn: astro.nauticalDawn };
}

/** Instants at which a window may start or end inside an hour: the goal's limit, then the next darker stage. */
function darkEdges(astro: NightAstro, goal: Goal): { dusks: (number | null)[]; dawns: (number | null)[] } {
  const { dusk, dawn } = darkLimits(astro, goal);
  return goal === 'planets'
    ? { dusks: [dusk, astro.nauticalDusk], dawns: [dawn, astro.nauticalDawn] }
    : { dusks: [dusk, astro.astroDusk], dawns: [dawn, astro.astroDawn] };
}

const inHour = (instants: (number | null)[], from: number) =>
  instants.find((t) => t !== null && t > from && t < from + HOUR) ?? null;

/**
 * The best unbroken run of usable hours, where a longer good run beats a single better hour. The run then
 * grows over neighbours that are nearly as good, so that small differences do not cut a good night short.
 */
export function bestWindow(slots: Slot[], astro: NightAstro, goal: Goal, now: number): Window | null {
  const { dusks, dawns } = darkEdges(astro, goal);
  const limits = darkLimits(astro, goal);
  const follows = (i: number) => slots[i]?.time === (slots[i - 1]?.time ?? NaN) + HOUR;

  const windowOver = (from: number, to: number): Window | null => {
    const run = slots.slice(from, to + 1);
    const first = run[0];
    const last = run.at(-1);
    if (!first || !last) return null;
    // Darkness can begin part-way through the hour before the first dark sample.
    const clearBefore = follows(from) && (slots[from - 1]?.score.factors.clear ?? 0) >= MOSTLY_CLEAR;
    const edge = clearBefore ? inHour(dusks, first.time - HOUR) : null;
    const start = Math.max(edge ?? first.time, limits.dusk ?? -Infinity, now);
    const end = Math.min(inHour(dawns, last.time) ?? last.time + HOUR, limits.dawn ?? Infinity);
    const quality = mean(run.map((s) => s.score.score));
    return { start, end, slots: run, quality, value: quality * durationEffect((end - start) / HOUR) };
  };

  let best: { from: number; to: number; window: Window } | null = null;
  for (let from = 0; from < slots.length; from++) {
    for (let to = from; slots[to]?.score.usable && (to === from || follows(to)); to++) {
      const window = windowOver(from, to);
      if (window && window.end - window.start >= MIN_WINDOW && window.value > (best?.window.value ?? 0)) {
        best = { from, to, window };
      }
    }
  }
  if (!best) return null;

  let { from, to } = best;
  const { value, quality } = best.window;
  const nearlyAsGood = (slot: Slot | undefined) => slot?.score.usable && slot.score.score >= NEARLY_AS_GOOD * quality;
  while (follows(from) && nearlyAsGood(slots[from - 1])) from--;
  while (follows(to + 1) && nearlyAsGood(slots[to + 1])) to++;
  const grown = windowOver(from, to);
  return grown && { ...grown, value };
}
