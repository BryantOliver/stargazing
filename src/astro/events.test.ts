import { describe, expect, it } from 'vitest';
import { dateKey, DAY, nightKey } from '../shared/time';
import type { EventKind, Site, SkyEvent } from '../shared/types';
import { observerAt, separation, sunAltitude } from './core';
import { horizontalAt, meteorShowers, upcomingEvents } from './index';
import { solarLongitudeTimes } from './showers';
import { adelaide, auckland, burgos, exmoor, london, longyearbyen, northPole, sydney, tromso, utc } from './test-sites';

function find(site: Site, kind: EventKind, from: string, days: number, title = ''): SkyEvent {
  const event = upcomingEvents(site, utc(from), days).find((e) => e.kind === kind && e.title.includes(title));
  if (!event) throw new Error(`no ${kind} ${title}`);
  return event;
}

const hoursApart = (a: number, b: string) => Math.abs(a - utc(b)) / 3_600_000;

describe('eclipses', () => {
  it('finds the total lunar eclipse of 21 January 2000', () => {
    const seen = find(london, 'lunar-eclipse', '2000-01-15T00:00', 10);
    expect(seen.title).toBe('Total lunar eclipse');
    expect(hoursApart(seen.time, '2000-01-21T04:43')).toBeLessThan(0.05);
    expect(seen.visible).toBe(true);
    expect(seen.nightKey).toBe('2000-01-20');
    expect(find(sydney, 'lunar-eclipse', '2000-01-15T00:00', 10).visible).toBe(false);
  });

  it('knows the Moon rose already eclipsed over London on 7 September 2025', () => {
    const event = find(london, 'lunar-eclipse', '2025-09-01T00:00', 10);
    expect(event.detail).toContain('covers it completely');
    expect(event.detail).toContain('already under way');
    // Totality ended at 18:52 UTC, about twenty minutes after moonrise.
    expect(hoursApart(event.viewTime ?? 0, '2025-09-07T18:42')).toBeLessThan(0.2);
  });

  it('makes 12 August 2026 total in northern Spain, partial in London and absent in Sydney', () => {
    const spain = find(burgos, 'solar-eclipse', '2026-08-01T00:00', 20);
    expect(spain.title).toBe('Total solar eclipse');
    expect(spain.importance).toBe(3);
    const uk = find(london, 'solar-eclipse', '2026-08-01T00:00', 20);
    expect(uk.title).toContain('Partial');
    expect(uk.detail).toMatch(/9[012]% of the Sun's face is covered, at 19:1[234]/);
    expect(uk.visible).toBe(true);
    const away = find(sydney, 'solar-eclipse', '2026-08-01T00:00', 20);
    expect(away.visible).toBe(false);
    for (const e of [spain, uk, away]) expect(e.warning).toMatch(/certified solar filters/);
  });
});

describe('eclipse listing', () => {
  it('files a morning solar eclipse under its own date', () => {
    expect(find(london, 'solar-eclipse', '2027-07-25T00:00', 20).nightKey).toBe('2027-08-02');
  });

  it('keeps an eclipse listed until its last contact, and no longer', () => {
    // At Burgos on 12 August 2026 the Moon leaves the Sun at about 19:21 UTC, long after the global peak at 17:46.
    const kinds = (from: string) => upcomingEvents(burgos, utc(from), 5).map((e) => e.kind);
    expect(kinds('2026-08-12T19:10')).toContain('solar-eclipse');
    expect(kinds('2026-08-12T19:30')).not.toContain('solar-eclipse');
  });

  it('never oversells the shallow penumbral eclipses of 2027', () => {
    // Penumbral magnitudes: 0.93 on 20 February, 0.001 on 18 July, 0.55 on 17 August.
    const lunar = upcomingEvents(sydney, utc('2027-01-01T00:00'), 300).filter((e) => e.kind === 'lunar-eclipse');
    expect(lunar.map((e) => e.id)).toEqual(['lunar-eclipse-2027-02-20', 'lunar-eclipse-2027-08-17']);
    expect(lunar[1]).toMatchObject({ visible: false, importance: 1 });
    expect(lunar[1]?.detail).not.toMatch(/greyness/);
    expect(find(london, 'lunar-eclipse', '2027-02-15T00:00', 10).visible).toBe(true);
  });
});

describe('planets', () => {
  it.each([
    ['Jupiter', '2023-11-03T05:00'], ['Mars', '2025-01-16T02:00'], ['Saturn', '2025-09-21T06:00'],
    ['Uranus', '2025-11-21T12:00'], ['Neptune', '2025-09-23T13:00'],
  ])('puts %s at opposition on %s', (planet, when) => {
    const from = new Date(utc(when) - 20 * DAY).toISOString().slice(0, 16);
    const event = find(exmoor, 'opposition', from, 40, planet);
    expect(hoursApart(event.time, when)).toBeLessThan(24);
    expect(event.visible).toBe(true);
  });

  it('finds the greatest elongations of early 2025', () => {
    const venus = find(london, 'elongation', '2025-01-01T00:00', 20, 'Venus');
    expect(hoursApart(venus.time, '2025-01-10T05:00')).toBeLessThan(24);
    expect(venus.detail).toContain('47 degrees from the Sun in the evening');
    const mercury = find(london, 'elongation', '2025-02-25T00:00', 20, 'Mercury');
    expect(hoursApart(mercury.time, '2025-03-08T06:00')).toBeLessThan(24);
    expect(mercury.look?.az).toBeGreaterThan(240);
  });

  it('finds the great conjunction of 2020, seen at dusk', () => {
    const event = find(sydney, 'conjunction', '2020-12-15T00:00', 12, 'Jupiter close to Saturn');
    expect(hoursApart(event.time, '2020-12-21T18:20')).toBeLessThan(12);
    expect(event.importance).toBe(3);
    expect(sunAltitude(observerAt(sydney), event.viewTime ?? 0)).toBeLessThan(-6);
    expect(event.look?.alt).toBeGreaterThan(5);
  });
});

describe('planet pairs', () => {
  const pairs = (from: string, days: number) => upcomingEvents(exmoor, utc(from), days)
    .filter((e) => e.kind === 'conjunction' && !e.title.startsWith('Moon'));

  it('lists Mars and Jupiter once when they come within 4.3 degrees in March 2027', () => {
    const found = pairs('2027-01-01T00:00', 180).filter((e) => e.title === 'Mars close to Jupiter');
    expect(found).toHaveLength(1);
    // The gap stays within 0.02 degrees of its smallest for days, so the exact moment is loosely defined.
    expect(hoursApart(found[0]?.time ?? 0, '2027-03-30T12:00')).toBeLessThan(48);
    expect(found[0]?.detail).toContain('about 4 degrees apart');
    expect(found[0]?.importance).toBe(1);
  });

  it('never repeats a pair within a few weeks', () => {
    const last = new Map<string, number>();
    for (const { title, time } of pairs('2025-01-01T00:00', 1500)) {
      expect(time - (last.get(title) ?? 0)).toBeGreaterThan(45 * DAY);
      last.set(title, time);
    }
    expect(last.size).toBeGreaterThan(3);
  });
});

describe('meteor showers', () => {
  it.each([
    ['QUA', '01-04'], ['ACE', '02-08'], ['LYR', '04-23'], ['ETA', '05-06'], ['CAP', '07-31'], ['SDA', '07-31'], ['PER', '08-13'],
    ['AUR', '09-01'], ['DRA', '10-09'], ['ORI', '10-22'], ['STA', '11-06'], ['NTA', '11-13'], ['LEO', '11-18'],
    ['GEM', '12-14'], ['URS', '12-23'],
  ])('peaks %s on the IMO date for 2027, %s', (code, date) => {
    const shower = meteorShowers.find((s) => s.code === code);
    const times = solarLongitudeTimes(shower?.solarLongitude ?? NaN, utc('2027-01-01T00:00'), utc('2028-01-01T00:00'));
    expect(times).toHaveLength(1);
    expect(Math.abs((times[0] ?? 0) - utc(`2027-${date}T12:00`))).toBeLessThan(1.5 * DAY);
  });

  const rate = (event: SkyEvent) => Number(/roughly (\d+)/.exec(event.detail)?.[1] ?? 0);

  it('quotes a local rate well under the ZHR, and lower still in town or moonlight', () => {
    const dark = rate(find(exmoor, 'meteor-shower', '2023-12-10T00:00', 8, 'Geminid'));
    const town = rate(find(london, 'meteor-shower', '2023-12-10T00:00', 8, 'Geminid'));
    const moonlit = rate(find(exmoor, 'meteor-shower', '2024-12-10T00:00', 8, 'Geminid'));
    expect(dark).toBeGreaterThan(50);
    expect(dark).toBeLessThan(150);
    expect(town).toBeLessThan(dark / 3);
    expect(moonlit).toBeLessThan(dark / 2);
  });

  it('points 40 to 50 degrees away from the radiant, in the dark', () => {
    const event = find(exmoor, 'meteor-shower', '2027-08-05T00:00', 14, 'Perseid');
    const time = event.viewTime ?? 0;
    const radiant = horizontalAt(exmoor, 48, 58, time, 'j2000');
    const away = separation(radiant.az, radiant.alt, event.look?.az ?? 0, event.look?.alt ?? 0);
    expect(away).toBeGreaterThan(40);
    expect(away).toBeLessThan(50);
    expect(sunAltitude(observerAt(exmoor), time)).toBeLessThan(-12);
  });

  it('does not offer northern showers to Sydney, or any in the Arctic summer', () => {
    expect(find(sydney, 'meteor-shower', '2026-12-18T00:00', 10, 'Ursid').visible).toBe(false);
    expect(find(sydney, 'meteor-shower', '2027-05-01T00:00', 10, 'Eta Aquariid').visible).toBe(true);
    expect(find(sydney, 'meteor-shower', '2027-02-01T00:00', 14, 'Alpha Centaurid').visible).toBe(true);
    expect(find(london, 'meteor-shower', '2027-02-01T00:00', 14, 'Alpha Centaurid').visible).toBe(false);
    expect(find(longyearbyen, 'meteor-shower', '2027-08-05T00:00', 14, 'Perseid').visible).toBe(false);
  });
});

describe('upcomingEvents', () => {
  it('dates the equinox, solstice and phases correctly', () => {
    expect(hoursApart(find(london, 'season', '2025-03-01T00:00', 30).time, '2025-03-20T09:01')).toBeLessThan(0.05);
    expect(hoursApart(find(london, 'season', '2026-12-01T00:00', 30).time, '2026-12-21T20:50')).toBeLessThan(0.05);
    expect(hoursApart(find(london, 'moon-phase', '2024-04-05T00:00', 10, 'New').time, '2024-04-08T18:21')).toBeLessThan(0.05);
  });

  const sites = [london, sydney, tromso, longyearbyen, northPole, auckland, adelaide];

  it.each(sites.map((s) => [s.name, s] as const))('is consistent for a year at %s', (_, site) => {
    const from = utc('2026-12-25T12:00');
    const events = upcomingEvents(site, from, 365);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    expect(events.map((e) => e.time)).toEqual(events.map((e) => e.time).sort((a, b) => a - b));
    for (const e of events) {
      expect(e.visible).toBe(e.viewTime !== null);
      expect(e.nightKey).toBe((e.kind === 'solar-eclipse' ? dateKey : nightKey)(e.viewTime ?? e.time, site.timeZone));
      expect(e.detail).not.toMatch(/undefined|NaN|null/);
      if (e.look) expect(e.look.alt).toBeGreaterThan(-1);
      if (e.kind === 'solar-eclipse') expect(e.warning).toBeTruthy();
    }
  });

  it('gives the same events the same IDs whenever the search starts', () => {
    const early = upcomingEvents(london, utc('2027-01-01T00:00'), 60).filter((e) => e.time > utc('2027-01-12T00:00'));
    const late = upcomingEvents(london, utc('2027-01-09T17:23'), 51).filter((e) => e.time > utc('2027-01-12T00:00'));
    const lastTime = Math.min(early.at(-1)?.time ?? 0, late.at(-1)?.time ?? 0);
    const ids = (events: SkyEvent[]) => events.filter((e) => e.time <= lastTime).map((e) => e.id);
    expect(ids(late).length).toBeGreaterThan(5);
    expect(ids(late)).toEqual(ids(early));
  });
});
