import { describe, expect, it } from 'vitest';
import type { Forecast, Goal, NightAstro, NightForecast, Site } from '../shared/types';
import { HOUR } from '../shared/time';
import { lastDarkEnd, scoreNight, scoreOutlook } from './index';
import { at, forecast, FULL_MOON, fullMoonNight, night, OVERCAST, site, START } from './fixtures';

function run(
  { astro = night(), data = forecast(), where = site, goal = 'general', now = START }:
  { astro?: NightAstro; data?: Forecast; where?: Site; goal?: Goal; now?: number } = {},
): NightForecast {
  const result = scoreNight(astro, data, where, goal, now);
  if (!result) throw new Error('expected a scored night');
  expect(result.reasons.length).toBeGreaterThanOrEqual(3);
  expect(result.reasons.length).toBeLessThanOrEqual(5);
  for (const { text } of result.reasons) expect(text).not.toMatch(/\u2014|NaN|undefined|Infinity|null/);
  return result;
}
const text = (n: NightForecast) => n.reasons.map((r) => r.text).join('\n');

describe('verdict', () => {
  it('calls a clear moonless night at Bortle 3 excellent, through all of full darkness', () => {
    const astro = night();
    const n = run({ astro });
    expect(n.verdict).toBe('excellent');
    expect(n.window).toMatchObject({ start: astro.astroDusk, end: astro.astroDawn });
    expect(n.confidence).toBe('high');
  });

  it('still calls a clear moonless night good in a city, while telling the truth about its sky', () => {
    const n = run({ where: { ...site, bortle: 8 } });
    expect(['good', 'excellent']).toContain(n.verdict);
    expect(n.hours[12]?.skyMag).toBeLessThan(18);
  });

  it.each(['general', 'deep-sky', 'planets'] as const)('calls an overcast night poor for %s, with no window', (goal) => {
    const n = run({ data: forecast(() => OVERCAST), goal });
    expect(n).toMatchObject({ verdict: 'poor', window: null });
    expect(n.reasons[0]?.text).toMatch(/^Cloud/);
    expect(text(n)).not.toMatch(/Moon|Haze|Dew|Clear from/);
  });

  it('separates the goals under a full Moon', () => {
    const astro = fullMoonNight();
    expect(run({ astro, goal: 'deep-sky' }).verdict).toBe('poor');
    expect(['good', 'excellent']).toContain(run({ astro, goal: 'planets' }).verdict);
  });
});

describe('window', () => {
  it('rates the best spell, not the average of a cloudy night', () => {
    const n = run({ data: forecast((h) => (h >= 22 || h < 2 ? {} : OVERCAST)) });
    expect(n.window).toMatchObject({ start: at(22), end: at(2) });
    expect(n.score).toBeGreaterThanOrEqual(75);
    expect(n.reasons[0]?.text).toBe('Clear from 22:00 to 02:00, then cloud moves in');
  });

  it('prefers a long good run to a single better hour', () => {
    const data = forecast((h) => {
      if (h === 19) return {};
      return h >= 22 || h < 3 ? { cloud: 8, cloudLow: 8 } : OVERCAST;
    });
    expect(run({ data }).window).toMatchObject({ start: at(22), end: at(3) });
  });

  it('is clipped to dusk and dawn inside an hour', () => {
    const short = night({ lowestSun: -16 });
    expect(run({ astro: short }).window).toMatchObject({ start: short.nauticalDusk, end: short.nauticalDawn });
    const long = night({ lowestSun: -51 });
    expect(run({ astro: long, goal: 'planets' }).window).toMatchObject({ start: long.nauticalDusk, end: long.nauticalDawn });
  });

  it('ends at dawn when the last dark sample falls exactly on it', () => {
    const n = run({ astro: fullMoonNight() });
    expect(n.hours[18]).toMatchObject({ time: at(6), usable: true });
    expect(n.window).toMatchObject({ start: at(18), end: at(6) });
  });

  it('is not cut short by small differences between good hours', () => {
    const astro = night();
    const data = forecast((h) => ({ cloudHigh: h % 5 }));
    expect(run({ astro, data }).window).toMatchObject({ start: astro.astroDusk, end: astro.astroDawn });
  });

  it('does not span missing hours', () => {
    const data = forecast();
    data.hours = data.hours.filter((h) => h.time !== at(23));
    expect(run({ data }).window).toMatchObject({ start: at(0), end: night().astroDawn });
  });

  it('never recommends time that has passed', () => {
    const early = forecast((h) => (h >= 18 && h < 22 ? {} : OVERCAST));
    expect(run({ data: early }).window?.end).toBe(at(22));
    expect(run({ data: early, now: at(20, 20) }).window).toMatchObject({ start: at(20, 20), end: at(22) });
    expect(run({ data: early, now: at(21, 45) }).window).toBeNull();
    const over = run({ now: at(7) });
    expect(over).toMatchObject({ window: null, verdict: 'poor' });
    expect(over.reasons[0]?.text).toMatch(/have passed/);
  });

  it('is not hidden by missing hours that have already passed', () => {
    const data = forecast();
    data.hours = data.hours.filter((h) => h.time >= at(1));
    expect(scoreNight(night(), data, site, 'general', START)).toBeNull();
    expect(run({ data, now: at(1, 30) }).window).toMatchObject({ start: at(1, 30), end: night().astroDawn });
  });

  it('is null when the forecast does not reach the night', () => {
    expect(scoreNight(night(), forecast(() => ({}), { hours: [] }), site, 'general', START)).toBeNull();
  });
});

describe('summer without full darkness', () => {
  it('accepts a nautical night with a penalty, and says why', () => {
    const n = run({ astro: night({ lowestSun: -15 }) });
    expect(n.window).not.toBeNull();
    expect(n.score).toBeLessThan(run().score);
    expect(text(n)).toMatch(/never gets fully dark/);
  });

  it('offers planets but not faint objects when the Sun stays above -12', () => {
    const astro = night({ lowestSun: -10 });
    expect(run({ astro, goal: 'deep-sky' })).toMatchObject({ window: null, verdict: 'poor' });
    expect(run({ astro, goal: 'planets' }).window).not.toBeNull();
  });

  it('copes with the midnight Sun', () => {
    const n = run({ astro: night({ lowestSun: 3 }) });
    expect(n).toMatchObject({ window: null, verdict: 'poor' });
    expect(n.reasons[0]?.text).toMatch(/not get dark enough/);
  });
});

describe('confidence', () => {
  it('falls with lead time and with disagreement', () => {
    const issued = (daysAgo: number, vary = {}) => run({ data: forecast(() => vary, { fetchedAt: START - daysAgo * 24 * HOUR }) });
    expect(issued(0).confidence).toBe('high');
    expect(issued(5).confidence).toBe('medium');
    expect(issued(12).confidence).toBe('low');
    expect(text(issued(12))).toMatch(/13 days ahead|12 days ahead/);
    const split = issued(3, { cloudP10: 0, cloudP90: 100, clearChance: 0.6 });
    expect(split.confidence).toBe('low');
    expect(text(split)).toMatch(/Forecasts disagree/);
  });
});

describe('reasons', () => {
  const litMoon = (moonUp: (utcHour: number) => boolean, rise: number | null, set: number | null) => night({
    hour: (h) => (moonUp(new Date(h.time).getUTCHours()) ? { ...FULL_MOON, moonPhaseAngle: 40 } : {}),
    change: { moon: { illumination: 0.6, phaseName: 'Gibbous', phaseLongitude: 100, rise, set } },
  });

  it('gives the moonset in the time zone of the site', () => {
    const astro = litMoon(() => true, null, at(6, 10));
    const n = run({ astro, where: { ...site, timeZone: 'Asia/Kathmandu' } });
    expect(text(n)).toMatch(/A 60% lit Moon is up until 11:55, which washes out faint objects/);
  });

  it('says nothing about a Moon that sets before the window', () => {
    const n = run({ astro: litMoon((h) => h >= 12 && h < 17, null, at(17)) });
    expect(n.window?.start).toBeGreaterThan(at(18));
    expect(text(n)).not.toMatch(/Moon/);
  });

  it('warns about dew, cold and haze, and marks estimated haze', () => {
    const n = run({ data: forecast(() => ({ tempC: 1, dewPointC: 0.5, aod: null, windKmh: 8 })) });
    expect(text(n)).toMatch(/Dew is likely/);
    expect(text(n)).toMatch(/Dress warmly: it will feel like -2°C/);
    expect(text(n)).toMatch(/Haze is low \(estimated/);
  });

  it('blames fog rather than cloud, and never also praises the air', () => {
    const n = run({ data: forecast(() => ({ visibilityM: 300 })) });
    expect(n.reasons[0]?.text).toMatch(/^Fog/);
    expect(text(n)).not.toMatch(/Haze is low/);
  });

  it('leads with rain when rain is what stops you', () => {
    const n = run({ data: forecast(() => ({ precipProb: 90 })) });
    expect(n.window).toBeNull();
    expect(text(n)).toMatch(/90% chance of rain/);
  });
});

describe('disagreement between forecasts', () => {
  const contradicted = { cloudP10: 90, cloudP90: 100, clearChance: 0 };

  it('lowers confidence and score when the ensemble contradicts a clear main forecast', () => {
    const n = run({ data: forecast(() => contradicted) });
    expect(n.confidence).toBe('low');
    expect(n.verdict).not.toBe('excellent');
    expect(text(n)).toMatch(/Forecasts disagree/);
  });

  it('notices when only 6% of members agree with the main forecast', () => {
    const data = forecast(() => ({ cloud: 10, cloudHigh: 10, cloudP10: 40, cloudP90: 100, clearChance: 0.06 }), { fetchedAt: START - 72 * HOUR });
    const n = run({ data });
    expect(n.confidence).toBe('low');
    expect(text(n)).toMatch(/Forecasts disagree/);
  });

  it('leaves a late night without the ensemble to the outlook, or else doubts it', () => {
    const lone = () => ({ cloudP10: null, cloudP90: null, clearChance: null });
    const late = { fetchedAt: START - 14 * 24 * HOUR };
    const outlook = [{ time: at(0), meanCloud: 50, clearChance: 0.4 }];
    expect(scoreNight(night(), forecast(lone, { ...late, outlook }), site, 'general', START)).toBeNull();
    const kept = run({ data: forecast(lone, late) });
    expect(kept.confidence).toBe('low');
    expect(kept.score).toBeLessThan(60);
    expect(run({ data: forecast(lone, { outlook }) }).verdict).toBe('excellent');
    expect(run({ data: forecast(() => ({}), { ...late, outlook }) }).verdict).toBe('excellent');
  });
});

describe('moonlight wording', () => {
  const moonNight = (rise: number | null, set: number | null, up: (time: number) => boolean) => night({
    hour: (h) => (up(h.time) ? { moonAlt: 40, moonIllum: 0.79, moonPhaseAngle: 54 } : {}),
    change: { moon: { illumination: 0.79, phaseName: 'Gibbous', phaseLongitude: 126, rise, set } },
  });

  it('never calls the sky as dark as it gets while the Moon washes it out', () => {
    for (const lastUp of [21, 22, 1, 4]) {
      const astro = moonNight(null, at(lastUp, 30), (t) => t <= at(lastUp));
      const data = forecast((h) => ((lastUp - h + 24) % 24 <= 2 ? {} : OVERCAST));
      expect(text(run({ astro, data }))).toMatch(/79% lit Moon/);
      expect(text(run({ astro, data }))).not.toMatch(/as dark as it gets/);
      expect(text(run({ astro, goal: 'planets' }))).not.toMatch(/as dark as it gets/);
    }
  });

  it('says that moonlight adds little in a bright city', () => {
    const astro = moonNight(null, null, () => true);
    astro.hours = astro.hours.map((h) => ({ ...h, moonPhaseAngle: 100 }));
    const n = run({ astro, where: { ...site, bortle: 9 } });
    expect(text(n)).toMatch(/adds little to the glow at your site/);
    expect(text(n)).not.toMatch(/washes out|hides some/);
  });

  it.each([[0.88, 'An 88%'], [0.18, 'An 18%'], [0.81, 'An 81%'], [0.79, 'A 79%'], [1, 'A 100%']])('uses the right article for %s', (illumination, start) => {
    const astro = moonNight(null, null, () => true);
    astro.moon.illumination = illumination;
    expect(text(run({ astro }))).toContain(`${start} lit Moon`);
  });

  it('does not report a Moon that set earlier in the current hour', () => {
    const astro = moonNight(null, at(1, 15), (t) => t <= at(1));
    const late = run({ astro, now: at(1, 27) });
    expect(late.window?.start).toBe(at(1, 27));
    expect(text(late)).not.toMatch(/lit Moon/);
    const data = forecast((h) => (h === 1 ? {} : OVERCAST));
    expect(text(run({ astro, data, now: at(1, 5) }))).toMatch(/lit Moon sets at 01:15/);
  });

  it('mentions a Moon that sets and rises again', () => {
    const astro = moonNight(at(4, 40), at(22, 54), (t) => t <= at(22) || t >= at(5));
    expect(text(run({ astro, where: { ...site, bortle: 7 } }))).toMatch(/Moon sets at 22:54 and rises again at 04:40, so look for faint objects in between/);
  });
});

describe('planets', () => {
  const planetsUp = (up: (utcHour: number) => boolean) =>
    night({ hour: (h) => ({ planetAlt: up(new Date(h.time).getUTCHours()) ? 40 : -10 }) });

  it('says so when no planet is up', () => {
    const n = run({ astro: planetsUp(() => false), goal: 'planets' });
    expect(n).toMatchObject({ window: null, verdict: 'poor' });
    expect(n.reasons[0]?.text).toMatch(/neither the Moon nor a bright planet/);
    expect(run({ astro: planetsUp(() => false) }).verdict).toBe('excellent');
  });

  it('waits for a planet to rise, and explains the late start', () => {
    const n = run({ astro: planetsUp((h) => h >= 2 && h < 12), goal: 'planets' });
    expect(n.window?.start).toBe(at(2));
    expect(text(n)).toMatch(/too low before about 02:00/);
  });
});

describe('darkness limits', () => {
  it('keeps deep-sky windows out of twilight where the night has full darkness', () => {
    const astro = night({ lowestSun: -40 });
    const hazyButEven = forecast(() => ({ cloud: 30, cloudHigh: 30 }));
    const n = run({ astro, data: hazyButEven, goal: 'deep-sky', where: { ...site, bortle: 9 } });
    expect(n.window).toMatchObject({ start: astro.astroDusk, end: astro.astroDawn });
    expect(n.hours.filter((h) => h.usable)).toHaveLength(astro.hours.filter((h) => h.sunAlt <= -18).length);
    const summer = night({ lowestSun: -16 });
    expect(run({ astro: summer, goal: 'deep-sky' }).window).toMatchObject({ start: summer.nauticalDusk });
  });

  it('describes a polar night without a clock range', () => {
    const astro = night({ hour: () => ({ sunAlt: -30 }), change: {
      sunset: null, civilDusk: null, nauticalDusk: null, astroDusk: null, astroDawn: null, nauticalDawn: null, civilDawn: null, sunrise: null,
    } });
    const n = run({ astro });
    expect(n.window).toMatchObject({ start: astro.start, end: astro.end });
    expect(n.reasons[0]?.text).toBe('Clear and dark around the clock');
    expect(text(n)).not.toMatch(/12:00/);
    expect(text(run({ astro, data: forecast(() => OVERCAST) }))).not.toMatch(/12:00/);
  });

  it('ends the night after its last dark hour', () => {
    expect(lastDarkEnd(night(), 'general')).toBe(at(7));
    expect(lastDarkEnd(night(), 'deep-sky')).toBe(at(6));
    expect(lastDarkEnd(night({ lowestSun: 3 }), 'general')).toBe(at(2));
  });
});

describe('outlook', () => {
  const outlook = (clearChance: number) => forecast(() => ({}), {
    outlook: [18, 0, 6].map((h) => ({ time: at(h), meanCloud: 100 - 80 * clearChance, clearChance })),
  });

  it('combines the chance of clear sky with moonlight and night length', () => {
    const promise = (chance: number, astro = night()) => scoreOutlook(astro, outlook(chance), site)?.promise ?? NaN;
    expect(promise(0)).toBe(0);
    expect(promise(1)).toBeGreaterThan(90);
    expect(promise(0.8)).toBeGreaterThan(promise(0.4));
    expect(promise(0.8, fullMoonNight())).toBeLessThan(0.7 * promise(0.8));
    expect(promise(0.8, night({ lowestSun: -14 }))).toBeLessThan(promise(0.8));
  });

  it('uses the nearest point on a short night, and is null out of range', () => {
    const short = night({ lowestSun: -14 });
    const near = forecast(() => ({}), { outlook: [{ time: at(2), meanCloud: 20, clearChance: 0.7 }] });
    expect(scoreOutlook(short, near, site)?.clearChance).toBe(0.7);
    expect(scoreOutlook(night(), forecast(), site)).toBeNull();
  });
});
