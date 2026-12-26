import type { Confidence, Goal, NightAstro, Reason, Site } from '../shared/types';
import { HOUR } from '../shared/time';
import { moonGlow, siteMag } from './brightness';
import { fogFactor, placementFactor, PLANET_MIN_ALT } from './factors';
import { MOSTLY_CLEAR } from './hour';
import { mean } from './math';
import { darkLimits, sunLimitFor, type Slot, type Window } from './slots';

const MAX_REASONS = 5;
const MIN_REASONS = 3;
/** A gap between the main forecast and the ensemble worth warning about, in points of cloud cover. */
export const CONFLICT = 35;

export interface Night {
  astro: NightAstro;
  site: Site;
  goal: Goal;
  window: Window | null;
  /** Dark hours still to come. */
  darkSlots: Slot[];
  confidence: Confidence;
  leadHours: number;
  spread: number | null;
  gap: number | null;
}

/** Lower ranks are shown first. */
interface Ranked extends Reason {
  rank: number;
}

const say = (rank: number, tone: Reason['tone'], text: string): Ranked => ({ rank, tone, text });

const clocks = new Map<string, Intl.DateTimeFormat>();
function clock(time: number, timeZone: string): string {
  let format = clocks.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    clocks.set(timeZone, format);
  }
  return format.format(time);
}

const clearness = (slots: Slot[]) => mean(slots.map((s) => s.score.factors.clear));
const known = (values: (number | null)[]) => values.filter((v) => v !== null);

function windowHeadline({ window, darkSlots, site }: Night & { window: Window }): Ranked {
  const clear = clearness(window.slots);
  const word = clear >= 0.9 ? 'Clear' : clear >= 0.7 ? 'Mostly clear' : 'Partly clear';
  const cloudy = (slots: Slot[]) => slots.length > 0 && clearness(slots) < MOSTLY_CLEAR;
  const after = darkSlots.filter((s) => s.time >= window.end).slice(0, 3);
  const before = darkSlots.filter((s) => s.time < window.start && !window.slots.includes(s)).slice(-3);
  const context = cloudy(after) ? ', then cloud moves in' : cloudy(before) ? ', after earlier cloud' : '';
  const allDay = window.end - window.start > 23 * HOUR;
  const span = allDay
    ? 'and dark around the clock'
    : `from ${clock(window.start, site.timeZone)} to ${clock(window.end, site.timeZone)}`;
  return say(0, clear >= 0.7 ? 'good' : 'info', `${word} ${span}${context}`);
}

function noWindowHeadline({ astro, darkSlots, goal, site }: Night): Ranked[] {
  if (!darkSlots.some((s) => s.sky.sunAlt <= sunLimitFor(astro, goal))) return [];
  const clearSlots = darkSlots.filter((s) => s.score.factors.clear >= MOSTLY_CLEAR);
  if (clearSlots.length > 0) {
    const moonlit = clearSlots.every((s) => s.score.factors.dark < 0.35 && s.sky.moonAlt > 0);
    const tooLow = goal === 'planets' && clearSlots.every((s) => s.sky.planetAlt <= PLANET_MIN_ALT);
    const sky = clearness(darkSlots) >= 0.7 ? 'The sky should be clear' : 'The sky clears at times';
    if (tooLow) return [say(0, 'bad', `${sky}, but neither the Moon nor a bright planet rises high enough to see well`)];
    return [say(0, 'bad', moonlit
      ? `${sky}, but moonlight is too bright for faint objects`
      : 'Any clear spell is too short or too poor to plan around')];
  }
  if (mean(darkSlots.map((s) => fogFactor(s.weather.visibilityM))) < 0.5) {
    return [say(0, 'bad', 'Fog is likely to hide the sky through the dark hours')];
  }
  const [clearest] = [...darkSlots].sort((a, b) => b.score.factors.clear - a.score.factors.clear);
  const thins = clearest && clearest.score.factors.clear - clearness(darkSlots) > 0.15;
  return [
    say(0, 'bad', 'Cloud is likely to hide most of the sky through the dark hours'),
    thins
      ? say(1, 'info', `The best chance of a gap is around ${clock(clearest.time, site.timeZone)}`)
      : say(1, 'bad', 'No clear spell is expected'),
  ];
}

function twilightReason({ astro, goal, darkSlots, site }: Night): Ranked[] {
  if (astro.darkest === 'astronomical') return [];
  const [darkest] = [...darkSlots].sort((a, b) => a.sky.sunAlt - b.sky.sunAlt);
  const around = darkest ? ` It is darkest around ${clock(darkest.time, site.timeZone)}.` : '';
  if (darkest && darkest.sky.sunAlt <= sunLimitFor(astro, goal)) {
    return [goal === 'planets'
      ? say(8, 'info', 'The sky never gets fully dark at this time of year, but planets still show well')
      : say(3, 'info', `The sky never gets fully dark at this time of year, so the faintest objects are lost.${around}`)];
  }
  return [
    say(0, 'bad', `The sky does not get dark enough on this night.${around}`),
    say(1, 'info', astro.darkest === 'none'
      ? 'Look again when the nights are longer'
      : 'Bright planets and the brightest stars may still show if the sky is clear'),
  ];
}

/** Extra glow below this, in magnitudes, goes unnoticed. */
const FAINT_GLOW = 0.2;
const STRONG_GLOW = 1;

/** Whether the Moon is up at an instant: from its rise and set where known, otherwise from the nearest sample. */
function moonIsUp({ moon }: NightAstro, slots: Slot[], time: number): boolean {
  const events = [{ at: moon.rise, up: true }, { at: moon.set, up: false }]
    .flatMap(({ at, up }) => (at === null ? [] : [{ at, up }]))
    .sort((a, b) => a.at - b.at);
  const last = events.filter((e) => e.at <= time).at(-1);
  if (last) return last.up;
  const next = events[0];
  return next ? !next.up : (slots[0]?.sky.moonAlt ?? 0) > 0;
}

/** Average extra glow while the Moon is up between two instants. Zero when it is down throughout. */
function moonEffect({ astro, site }: Night, slots: Slot[], start: number, end: number): number {
  const { rise } = astro.moon;
  if (!moonIsUp(astro, slots, start) && !(rise !== null && rise > start && rise < end)) return 0;
  const lit = slots.filter((s) => s.sky.moonAlt > 0);
  return lit.length > 0 ? mean(lit.map((s) => moonGlow(s.sky, site.bortle))) : 0;
}

function moonReason(night: Night, slots: Slot[], start: number, end: number): Ranked[] {
  const { astro, goal, site } = night;
  const { illumination, rise, set } = astro.moon;
  const inside = (t: number | null): t is number => t !== null && t > start && t < end;
  const upAtStart = moonIsUp(astro, slots, start);
  // A Moon that is up for less than an hour, between samples, is not worth a reason.
  if ((!upAtStart && !inside(rise)) || !slots.some((s) => s.sky.moonAlt > 0)) return [];

  const at = (t: number) => clock(t, site.timeZone);
  const percent = Math.round(illumination * 100);
  const moon = `${/^(8|11$|18$)/.test(String(percent)) ? 'An' : 'A'} ${percent}% lit Moon`;
  const setsFirst = upAtStart && inside(set);
  const risesAgain = setsFirst && inside(rise) && rise > set;
  const returns = risesAgain ? ` and rises again at ${at(rise)}` : '';
  let when = 'is up';
  if (setsFirst) when = `sets at ${at(set)}${returns}`;
  else if (upAtStart && set !== null && set > start) when = `is up until ${at(set)}`;
  else if (!upAtStart && inside(rise)) when = inside(set) && set > rise ? `is up from ${at(rise)} to ${at(set)}` : `rises at ${at(rise)}`;

  if (goal === 'planets') return [say(8, 'info', `${moon} ${when}, but it barely affects planets`)];
  const glow = moonEffect(night, slots, start, end);
  if (glow < FAINT_GLOW) return [say(8, 'info', `${moon} ${when}, but adds little to the glow at your site`)];
  if (risesAgain) return [say(3, 'info', `${moon} ${when}, so look for faint objects in between`)];
  if (setsFirst) return [say(3, 'info', `${moon} ${when}, and the sky is darker after that`)];
  if (!upAtStart && !inside(set)) return [say(3, 'info', `${moon} ${when}, so look for faint objects before then`)];
  return [glow >= STRONG_GLOW
    ? say(3, 'bad', `${moon} ${when}, which washes out faint objects`)
    : say(3, 'info', `${moon} ${when}, which hides some faint objects`)];
}

/** Whether the targets, rather than the weather, limit an evening of planets. */
function planetReasons({ goal, site, darkSlots }: Night, window: Window): Ranked[] {
  if (goal !== 'planets') return [];
  const lost = (slots: Slot[]) => slots.length > 0
    && slots.every((s) => s.score.factors.clear >= MOSTLY_CLEAR && s.sky.planetAlt <= PLANET_MIN_ALT);
  const outside = darkSlots.filter((s) => !window.slots.includes(s));
  if (mean(window.slots.map((s) => placementFactor(s.sky.planetAlt))) < 0.7) {
    return [say(2, 'info', 'The Moon and planets stay low in the sky, which blurs the view')];
  }
  if (lost(outside.filter((s) => s.time < window.start).slice(-1))) {
    return [say(2, 'info', `The Moon and planets are too low before about ${clock(window.start, site.timeZone)}`)];
  }
  if (lost(outside.filter((s) => s.time >= window.end).slice(0, 1))) {
    return [say(2, 'info', `The Moon and planets are too low after about ${clock(window.end, site.timeZone)}`)];
  }
  return [];
}

function skyReasons(night: Night, { slots, start, end }: Window): Ranked[] {
  const { astro, goal, site } = night;
  const reasons: Ranked[] = [];
  const glow = siteMag(site.bortle) - mean(slots.map((s) => s.score.skyMag));
  if (astro.darkest === 'astronomical' && glow < FAINT_GLOW && moonEffect(night, slots, start, end) < FAINT_GLOW) {
    reasons.push(say(goal === 'planets' ? 9 : 5, 'good', 'The sky is as dark as it gets at your site'));
  }

  const foggy = slots.some((s) => fogFactor(s.weather.visibilityM) < 0.75);
  if (foggy) {
    reasons.push(say(2, 'bad', 'Mist or fog may form and hide the sky'));
  } else {
    const transparency = mean(slots.map((s) => s.score.factors.transparency));
    const note = slots.some((s) => s.score.hazeEstimated) ? ' (estimated from visibility and humidity)' : '';
    if (transparency >= 0.75) reasons.push(say(6, 'good', `Haze is low${note}`));
    else if (transparency < 0.5) reasons.push(say(4, 'bad', `Haze or damp air will dim faint stars${note}`));
    else reasons.push(say(goal === 'deep-sky' ? 4 : 7, 'info', `A little haze or moisture softens the view${note}`));
  }

  const seeing = mean(slots.map((s) => s.score.factors.seeing));
  const rank = goal === 'planets' ? 3 : 9;
  if (seeing >= 0.65) reasons.push(say(rank, 'good', 'The air should be steady, which suits planets (an estimate)'));
  else if (seeing < 0.4) reasons.push(say(rank, 'bad', 'The air looks unsteady, so planets may shimmer in a telescope (an estimate)'));
  return reasons;
}

/** Wind chill in its usual range, otherwise the air temperature. */
function feelsLike(tempC: number, windKmh: number): number {
  if (tempC > 10 || windKmh < 5) return tempC;
  const v = windKmh ** 0.16;
  return 13.12 + 0.6215 * tempC - 11.37 * v + 0.3965 * tempC * v;
}

function groundReasons(slots: Slot[]): Ranked[] {
  const reasons: Ranked[] = [];
  const weather = slots.map((s) => s.weather);
  const rain = Math.max(0, ...known(weather.map((w) => w.precipProb)));
  if (rain >= 30) reasons.push(say(1, 'bad', `There is a ${Math.round(rain)}% chance of rain, so keep equipment covered`));
  const gust = Math.max(0, ...known(weather.map((w) => w.gustKmh)));
  if (gust >= 40) reasons.push(say(1, 'bad', `Gusts could reach ${Math.round(gust)} km/h, enough to topple a telescope`));

  const damp = weather.filter((w) =>
    w.tempC !== null && w.dewPointC !== null && w.tempC - w.dewPointC < 2 && (w.windKmh ?? 0) < 20);
  if (damp.length > 0) {
    const frost = damp.some((w) => (w.tempC ?? 1) <= 0);
    reasons.push(say(6, 'info', `${frost ? 'Frost' : 'Dew'} is likely: keep lenses covered`));
  }

  const chill = known(weather.map((w) => (w.tempC === null ? null : feelsLike(w.tempC, w.windKmh ?? 0))));
  const coldest = Math.round(Math.min(Infinity, ...chill));
  if (coldest <= 2) reasons.push(say(7, 'info', `Dress warmly: it will feel like ${coldest || 0}°C`));
  else if (coldest <= 9) reasons.push(say(7, 'info', `Bring a warm layer: it will feel like ${coldest}°C`));
  return reasons;
}

function certainty({ confidence, leadHours, spread, gap }: Night): Ranked {
  if ((gap ?? 0) >= CONFLICT || ((spread ?? 0) > 60 && confidence !== 'high')) {
    return say(2, 'info', 'Forecasts disagree about the cloud, so check again nearer the time');
  }
  if (confidence === 'low') {
    return say(2, 'info', `This is ${Math.round(leadHours / 24)} days ahead and uncertain, so check again nearer the time`);
  }
  return confidence === 'high'
    ? say(20, 'info', 'Confidence in this forecast is high')
    : say(20, 'info', 'Confidence in this forecast is moderate, so check again before you go');
}

function darkSpan({ astro, goal, site }: Night): Ranked[] {
  const { dusk, dawn } = darkLimits(astro, goal);
  if (astro.hours.every((h) => h.sunAlt <= sunLimitFor(astro, goal))) {
    return [say(21, 'info', 'It is dark around the clock at this time of year')];
  }
  if (dusk === null || dawn === null) return [];
  return [say(21, 'info', `Dark hours run from ${clock(dusk, site.timeZone)} to ${clock(dawn, site.timeZone)}`)];
}

function pickReasons(candidates: Ranked[]): Reason[] {
  const sorted = candidates.sort((a, b) => a.rank - b.rank);
  const important = sorted.filter((r) => r.rank < 20).slice(0, MAX_REASONS);
  const filler = sorted.filter((r) => r.rank >= 20).slice(0, Math.max(0, MIN_REASONS - important.length));
  return [...important, ...filler].map(({ tone, text }) => ({ tone, text }));
}

/** Three to five plain sentences, the most useful first. */
export function explain(night: Night): Reason[] {
  const { window, darkSlots, goal } = night;
  if (darkSlots.length === 0) {
    return pickReasons([
      say(0, 'info', 'The dark hours of this night have passed'),
      say(1, 'info', 'Look at the next night for a new window'),
      ...darkSpan(night),
    ]);
  }
  const always = [certainty(night), ...darkSpan(night), ...twilightReason(night)];
  if (window) {
    return pickReasons([
      ...always,
      windowHeadline({ ...night, window }),
      ...moonReason(night, window.slots, window.start, window.end),
      ...planetReasons(night, window),
      ...skyReasons(night, window),
      ...groundReasons(window.slots),
    ]);
  }
  // Behind solid cloud, the Moon, haze and dew make no difference to the decision.
  const clearSlots = darkSlots.filter((s) => s.score.factors.clear >= MOSTLY_CLEAR);
  const [first, last] = [clearSlots[0], clearSlots.at(-1)];
  return pickReasons([
    ...always,
    ...noWindowHeadline(night),
    ...groundReasons(darkSlots).filter((r) => r.rank <= 1),
    ...(first && last && goal !== 'planets' ? moonReason(night, clearSlots, first.time, last.time) : []),
  ]);
}
