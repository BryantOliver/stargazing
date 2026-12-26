import { describe, expect, it } from 'vitest';
import { DAY, HOUR } from '../shared/time';
import { buildNight, solarSystemAt } from './index';
import { phaseName } from './night';
import { adelaide, auckland, london, longyearbyen, northPole, sydney, tromso, utc } from './test-sites';

const minutesApart = (a: number | null, b: number) => (a === null ? Infinity : Math.abs(a - b) / 60_000);

describe('buildNight', () => {
  it('matches published sunset and sunrise times', () => {
    const june = buildNight(london, '2024-06-20');
    expect(minutesApart(june.sunset, utc('2024-06-20T20:21'))).toBeLessThan(2);
    expect(minutesApart(june.sunrise, utc('2024-06-21T03:43'))).toBeLessThan(2);
    const december = buildNight(sydney, '2024-12-21');
    expect(minutesApart(december.sunset, utc('2024-12-21T09:05'))).toBeLessThan(3);
    expect(minutesApart(december.sunrise, utc('2024-12-21T18:41'))).toBeLessThan(3);
  });

  it('puts the twilight stages in order', () => {
    const n = buildNight(london, '2027-03-10');
    const stages = [n.start, n.sunset, n.civilDusk, n.nauticalDusk, n.astroDusk, n.astroDawn, n.nauticalDawn, n.civilDawn, n.sunrise, n.end];
    expect(stages).not.toContain(null);
    expect([...stages].sort((a, b) => Number(a) - Number(b))).toEqual(stages);
    expect(n.darkest).toBe('astronomical');
  });

  it('knows London has no true darkness at midsummer', () => {
    const n = buildNight(london, '2027-06-20');
    expect(n.darkest).toBe('nautical');
    expect(n.astroDusk).toBeNull();
    expect(n.nauticalDusk).not.toBeNull();
  });

  it('handles the midnight sun', () => {
    const n = buildNight(tromso, '2027-06-21');
    expect([n.sunset, n.sunrise, n.civilDusk, n.astroDawn]).toEqual([null, null, null, null]);
    expect(n.darkest).toBe('none');
  });

  it('handles the polar night at three depths', () => {
    const mainland = buildNight(tromso, '2026-12-21');
    expect([mainland.sunset, mainland.sunrise]).toEqual([null, null]);
    expect(mainland.civilDusk).not.toBeNull();

    const svalbard = buildNight(longyearbyen, '2026-12-21');
    expect([svalbard.sunset, svalbard.civilDusk, svalbard.civilDawn]).toEqual([null, null, null]);
    expect(svalbard.astroDusk).toBeLessThan(svalbard.astroDawn ?? 0);

    const pole = buildNight(northPole, '2026-12-21');
    expect([pole.astroDusk, pole.astroDawn, pole.moon.rise]).toEqual([null, null, null]);
    expect(pole.darkest).toBe('astronomical');
  });

  it('never puts a dawn before its dusk as the Sun returns to the Arctic', () => {
    for (let day = 1; day <= 28; day++) {
      const n = buildNight(longyearbyen, `2027-02-${String(day).padStart(2, '0')}`);
      if (n.sunset !== null && n.sunrise !== null) expect(n.sunrise).toBeGreaterThan(n.sunset);
      for (const t of [n.sunset, n.sunrise, n.civilDusk, n.civilDawn]) {
        if (t !== null) expect(t >= n.start && t < n.end).toBe(true);
      }
    }
  });

  it('spans 23 or 25 hours when the clocks change', () => {
    const spring = buildNight(london, '2027-03-27');
    const autumn = buildNight(london, '2027-10-30');
    expect((spring.end - spring.start) / HOUR).toBe(23);
    expect(spring.hours).toHaveLength(23);
    expect((autumn.end - autumn.start) / HOUR).toBe(25);
    expect(autumn.hours).toHaveLength(25);
  });

  it('keeps whole UTC hours in a half-hour zone', () => {
    const n = buildNight(adelaide, '2026-12-25');
    expect(n.start).toBe(utc('2026-12-25T01:30'));
    expect(n.hours[0]?.time).toBe(utc('2026-12-25T02:00'));
    expect(n.hours).toHaveLength(24);
  });

  it('stays on the right date beside the date line', () => {
    const n = buildNight(auckland, '2026-12-31');
    expect(n.start).toBe(utc('2026-12-30T23:00'));
    expect(minutesApart(n.sunset, utc('2026-12-31T07:43'))).toBeLessThan(4);
  });

  it('has the Moon cross the horizon at its rise and set', () => {
    for (let day = 0; day < 28; day++) {
      const n = buildNight(sydney, new Date(utc('2027-04-01T00:00') + day * DAY).toISOString().slice(0, 10));
      const around = (time: number) => [n.hours.findLast((h) => h.time <= time), n.hours.find((h) => h.time > time)];
      if (n.moon.rise !== null) {
        const [before, after] = around(n.moon.rise);
        if (before && after) expect(after.moonAlt).toBeGreaterThan(before.moonAlt);
        expect(before?.moonAlt ?? -1).toBeLessThan(0.1);
      }
      if (n.moon.set !== null) expect(around(n.moon.set)[1]?.moonAlt ?? -1).toBeLessThan(0.1);
    }
  });

  it('tracks the highest of the Moon and bright planets', () => {
    const { hours } = buildNight(sydney, '2027-03-29');
    for (const h of hours) {
      const bright = solarSystemAt(sydney, h.time).filter((b) => ['moon', 'venus', 'mars', 'jupiter', 'saturn'].includes(b.id));
      expect(h.planetAlt).toBeCloseTo(Math.max(...bright.map((b) => b.alt)), 6);
    }
    // Mars and Jupiter ride high in the evening while the Moon is down.
    expect(hours.some((h) => h.moonAlt < 0 && h.planetAlt > 30)).toBe(true);
  });

  it('reports the phase of a known full and new Moon', () => {
    const full = buildNight(london, '2000-01-20').moon;
    expect(full.phaseName).toBe('Full Moon');
    expect(full.illumination).toBeGreaterThan(0.99);
    const fresh = buildNight(london, '2024-04-08').moon;
    expect(fresh.phaseName).toBe('New Moon');
    expect(fresh.illumination).toBeLessThan(0.01);
  });
});

it('names every part of the lunar cycle', () => {
  expect([359, 45, 90, 135, 180, 225, 270, 315].map(phaseName)).toEqual([
    'New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent',
  ]);
});
