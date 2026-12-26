import { describe, expect, it } from 'vitest';
import type { Goal, HourSky, HourWeather } from '../shared/types';
import { scoreHour } from './index';
import { FULL_MOON, OVERCAST, site, sky, weather } from './fixtures';

const OVERCAST_MAIN = { cloud: 100, cloudLow: 100 };
const GOALS: Goal[] = ['general', 'deep-sky', 'planets'];
const score = (w: Partial<HourWeather> = {}, s: Partial<HourSky> = {}, goal: Goal = 'general', lead = 0, bortle = site.bortle) =>
  scoreHour(weather(w), sky(s), { ...site, bortle }, goal, lead);

function expectNeverRises(values: number[]) {
  values.slice(1).forEach((v, i) => expect(v).toBeLessThanOrEqual((values[i] ?? 0) + 1e-9));
  expect(values.at(-1)).toBeLessThan(values[0] ?? 0);
}

describe('cloud', () => {
  it.each(['cloudLow', 'cloudMid', 'cloudHigh', 'cloud'] as const)('never raises the score as %s grows', (layer) => {
    for (const goal of GOALS) expectNeverRises([0, 20, 40, 60, 80, 100].map((v) => score({ [layer]: v }, {}, goal).score));
  });

  it.each([{ cloudLow: 100 }, { cloudMid: 100 }, { cloudHigh: 100 }, {}])('is poor when overcast by any layer: %o', (layer) => {
    for (const goal of GOALS) {
      const s = score({ cloudP10: 95, cloudP90: 100, clearChance: 0, cloud: 100, ...layer }, {}, goal);
      expect(s.score).toBeLessThan(35);
      expect(s.usable).toBe(false);
    }
  });

  it('forgives thin high cloud more than low cloud', () => {
    expect(score({ cloud: 60, cloudHigh: 60 }).score).toBeGreaterThan(score({ cloud: 60, cloudLow: 60 }).score + 10);
  });

  it('gives the ensemble a quarter of the say at first, and more beyond two days', () => {
    const doubtful = { cloudP10: 70, cloudP90: 100, clearChance: 0 };
    const clear = (lead: number) => score(doubtful, {}, 'general', lead).factors.clear;
    expect(clear(0)).toBeCloseTo(1 - 0.25 * 0.886, 2);
    expect(clear(48)).toBe(clear(0));
    expectNeverRises([48, 72, 120, 240].map(clear));
    expect(clear(240)).toBeCloseTo(1 - 0.8 * 0.886, 2);
    expect(clear(400)).toBe(clear(240));
  });

  it('draws a lone model run towards a typical sky as it ages', () => {
    const lone = { cloudP10: null, cloudP90: null, clearChance: null };
    const clear = (w: Partial<HourWeather>, lead: number) => score({ ...lone, ...w }, {}, 'general', lead).factors.clear;
    expect(clear({}, 24)).toBe(1);
    expect(clear({}, 300)).toBeCloseTo(0.52);
    expect(clear(OVERCAST_MAIN, 300)).toBeCloseTo(0.32);
  });
});

describe('darkness', () => {
  it('puts a high full Moon at a dark site between 17.5 and 18.5 mag per square arcsecond', () => {
    const { skyMag } = score({}, FULL_MOON);
    expect(skyMag).toBeGreaterThan(17.5);
    expect(skyMag).toBeLessThan(18.5);
  });

  it('reports the known darkness of the site when there is no Moon', () => {
    expect(score().skyMag).toBeCloseTo(21.45, 1);
    expect(score({}, {}, 'general', 0, 8).skyMag).toBeCloseTo(17.8, 1);
  });

  it('never improves as the Moon climbs or fills', () => {
    for (const goal of GOALS) {
      expectNeverRises([-5, 1, 10, 30, 60, 90].map((moonAlt) => score({}, { ...FULL_MOON, moonAlt }, goal).factors.dark));
      expectNeverRises([180, 120, 90, 45, 0].map((moonPhaseAngle) => score({}, { ...FULL_MOON, moonPhaseAngle }, goal).factors.dark));
    }
  });

  it('ignores a full Moon below the horizon', () => {
    expect(score({}, { ...FULL_MOON, moonAlt: -1 })).toEqual(score());
  });

  it('never improves as the Sun climbs, and needs the Sun well down', () => {
    expectNeverRises([-20, -15, -12, -9, -6, 0, 20].map((sunAlt) => score({}, { sunAlt }).factors.dark));
    expect(score({}, { sunAlt: -11 }).usable).toBe(false);
    expect(score({}, { sunAlt: -11 }, 'planets').usable).toBe(true);
    expect(score({}, { sunAlt: -5 }, 'planets').usable).toBe(false);
  });

  it('lets a full Moon hurt faint objects far more than planets', () => {
    const lost = (goal: Goal) => score({}, {}, goal).score - score({}, FULL_MOON, goal).score;
    expect(lost('planets')).toBeLessThan(15);
    expect(lost('deep-sky')).toBeGreaterThan(50);
    expect(lost('general')).toBeGreaterThan(lost('planets'));
    expect(lost('general')).toBeLessThan(lost('deep-sky'));
  });
});

describe('haze and fog', () => {
  it('never improves with more aerosol, water vapour or poorer visibility', () => {
    expectNeverRises([0.05, 0.1, 0.3, 0.8, 2].map((aod) => score({ aod }).score));
    expectNeverRises([5, 15, 30, 50].map((pwvMm) => score({ pwvMm }).score));
    expectNeverRises([40_000, 10_000, 4000, 1000, 100].map((visibilityM) => score({ visibilityM }).score));
  });

  it('rules an hour out in fog, even without cloud', () => {
    expect(score({ visibilityM: 200 })).toMatchObject({ score: 0, usable: false });
  });

  it('says when haze is inferred, and infers it from visibility and humidity', () => {
    expect(score().hazeEstimated).toBe(false);
    const guess = (w: Partial<HourWeather>) => score({ aod: null, ...w });
    expect(guess({}).hazeEstimated).toBe(true);
    expect(guess({ visibilityM: 9000 }).factors.transparency).toBeLessThan(guess({}).factors.transparency);
    expect(guess({ humidity: 98 }).factors.transparency).toBeLessThan(guess({}).factors.transparency);
  });
});

describe('planet altitude', () => {
  it('matters only for the planets goal, which needs a target above 10 degrees', () => {
    const planets = (planetAlt: number) => score({}, { planetAlt }, 'planets');
    expectNeverRises([60, 25, 18, 11, 9, 0, -20].map((alt) => planets(alt).score));
    expect(planets(25).score).toBe(planets(60).score);
    expect([planets(9).usable, planets(12).usable]).toEqual([false, true]);
    expect(score({}, { planetAlt: -20 })).toEqual(score());
  });
});

describe('seeing and comfort', () => {
  it('stays neutral without upper-air data, and gets worse with the jet stream', () => {
    const none = { jetKmh: null, wind850Kmh: null, temp850C: null, temp500C: null, windKmh: null };
    expect(score(none).factors.seeing).toBeCloseTo(0.55);
    expectNeverRises([40, 100, 150, 250].map((jetKmh) => score({ jetKmh }, {}, 'planets').score));
  });

  it('weighs seeing most for planets', () => {
    const lost = (goal: Goal) => score({}, {}, goal).score - score({ jetKmh: 250 }, {}, goal).score;
    expect(lost('planets')).toBeGreaterThan(2 * lost('general'));
  });

  it('caps the score for likely rain or dangerous gusts', () => {
    expect(score({ precipProb: 80 })).toMatchObject({ usable: false });
    expect(score({ gustKmh: 80 })).toMatchObject({ usable: false });
    expect(score({ precipProb: 80 }).score).toBeLessThanOrEqual(20);
  });

  it('lets cold alone make only a small difference', () => {
    expect(score().score - score({ tempC: -10, dewPointC: -20 }).score).toBeLessThan(10);
  });
});

it('gives finite factors from 0 to 1 when everything optional is missing', () => {
  const optional = Object.keys(weather()).filter((k) => !['time', 'cloud', 'cloudLow', 'cloudMid', 'cloudHigh'].includes(k));
  const s = score(Object.fromEntries(optional.map((k) => [k, null])));
  for (const factor of Object.values(s.factors)) {
    expect(factor).toBeGreaterThan(0);
    expect(factor).toBeLessThanOrEqual(1);
  }
  expect(s.usable).toBe(true);
  expect(score({ ...OVERCAST, visibilityM: null }).usable).toBe(false);
});
