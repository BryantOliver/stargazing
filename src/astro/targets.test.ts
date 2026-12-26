import { describe, expect, it } from 'vitest';
import type { Goal, Site, Target } from '../shared/types';
import { observerAt, sunAltitude } from './core';
import { buildNight, findTargets } from './index';
import { exmoor, london, northPole, sydney, tromso } from './test-sites';

function tonight(site: Site, key: string, goal: Goal = 'general'): Target[] {
  const night = buildNight(site, key);
  return findTargets(site, night, { start: night.start, end: night.end }, goal);
}

const ids = (targets: Target[]) => targets.map((t) => t.id);

describe('findTargets', () => {
  it.each([
    ['Exmoor winter', exmoor, '2027-01-08'], ['Exmoor autumn', exmoor, '2027-10-01'], ['London', london, '2027-03-05'],
    ['Sydney winter', sydney, '2027-06-05'], ['Sydney summer', sydney, '2027-01-08'], ['Tromso', tromso, '2026-12-28'],
  ] as const)('offers a ranked, observable list: %s', (_, site, key) => {
    const targets = tonight(site, key);
    expect(targets.length).toBeGreaterThanOrEqual(12);
    expect(targets.length).toBeLessThanOrEqual(20);
    expect(new Set(ids(targets)).size).toBe(targets.length);
    expect(targets.map((t) => t.rank)).toEqual(targets.map((t) => t.rank).sort((a, b) => b - a));
    for (const t of targets) {
      expect(t.best.alt).toBeGreaterThanOrEqual(15);
      expect(t.rank).toBeLessThanOrEqual(100);
      expect(sunAltitude(observerAt(site), t.bestTime)).toBeLessThan(0);
    }
  });

  it('shows each hemisphere its own sky', () => {
    expect(ids(tonight(exmoor, '2027-01-08'))).toContain('m42');
    const south = ids(tonight(sydney, '2027-06-05'));
    expect(south).toContain('omega-centauri');
    expect(south).toContain('milky-way-core');
    for (const id of ['omega-centauri', '47-tucanae', 'southern-cross', 'milky-way-core']) {
      expect(ids(tonight(exmoor, '2027-06-05'))).not.toContain(id);
    }
  });

  it('lets moonlight spoil faint objects but not planets', () => {
    // New Moon on 7 January 2027, full on 22 January.
    const rankOf = (key: string, id: string) => tonight(exmoor, key).find((t) => t.id === id)?.rank ?? 0;
    expect(rankOf('2027-01-22', 'm31')).toBeLessThan(rankOf('2027-01-08', 'm31') * 0.8);
    expect(rankOf('2027-01-22', 'jupiter')).toBeGreaterThan(rankOf('2027-01-08', 'jupiter') * 0.9);
  });

  it('follows the goal', () => {
    expect(tonight(exmoor, '2027-01-08', 'planets')[0]?.kind).toBe('planet');
    expect(['galaxy', 'nebula', 'cluster']).toContain(tonight(exmoor, '2027-01-08', 'deep-sky')[0]?.kind);
  });

  it('does not send city observers after faint galaxies or call Uranus a naked-eye sight', () => {
    const city = tonight(london, '2027-01-08');
    expect(ids(city)).not.toContain('m51');
    expect(city.find((t) => t.id === 'm31')?.equipment ?? 'binoculars').toBe('binoculars');
    expect(city.find((t) => t.id === 'uranus')?.equipment).toBe('binoculars');
  });

  it('keeps best times inside the requested window', () => {
    const night = buildNight(exmoor, '2027-01-08');
    const window = { start: night.start + 8 * 3_600_000, end: night.start + 10 * 3_600_000 };
    for (const t of findTargets(exmoor, night, window, 'general')) {
      expect(t.bestTime).toBeGreaterThanOrEqual(window.start);
      expect(t.bestTime).toBeLessThanOrEqual(window.end);
    }
  });

  it('offers nothing in daylight', () => {
    expect(tonight(northPole, '2027-06-21')).toEqual([]);
    const night = buildNight(exmoor, '2027-01-08');
    expect(findTargets(exmoor, night, { start: night.end, end: night.start }, 'general')).toEqual([]);
  });
});
