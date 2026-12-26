import { ecfToLookAngles, eciToEcf, gstime, json2satrec, propagate, type OMMJsonObject } from 'satellite.js';
import { describe, expect, it } from 'vitest';
import { DAY } from '../shared/time';
import { observerAt, sunAltitude } from './core';
import { issPasses } from './index';
import { exmoor, longyearbyen, sydney, utc } from './test-sites';

const OMM = {
  OBJECT_NAME: 'ISS (ZARYA)', OBJECT_ID: '1998-067A', EPOCH: '2026-12-24T12:00:00.000000', MEAN_MOTION: 15.5,
  ECCENTRICITY: 0.0005, INCLINATION: 51.63, RA_OF_ASC_NODE: 100, ARG_OF_PERICENTER: 50, MEAN_ANOMALY: 310,
  EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U', NORAD_CAT_ID: 25544, ELEMENT_SET_NO: 999, REV_AT_EPOCH: 50000,
  BSTAR: 0.0002, MEAN_MOTION_DOT: 0.0001, MEAN_MOTION_DDOT: 0,
} satisfies OMMJsonObject;
const FROM = utc('2026-12-25T12:00');

function altitude(site: typeof exmoor, time: number): number {
  const date = new Date(time);
  const state = propagate(json2satrec(OMM), date);
  if (!state) throw new Error('propagation failed');
  const rad = Math.PI / 180;
  const place = { latitude: site.lat * rad, longitude: site.lon * rad, height: site.elevationM / 1000 };
  return ecfToLookAngles(place, eciToEcf(state.position, gstime(date))).elevation / rad;
}

describe('issPasses', () => {
  it.each([['Exmoor', exmoor], ['Sydney', sydney]] as const)('gives only real, dark, high-enough passes at %s', (_, site) => {
    const passes = issPasses(site, OMM, FROM, 10);
    expect(passes.length).toBeGreaterThan(0);
    for (const p of passes) {
      expect(p.start).toBeLessThanOrEqual(p.peak);
      expect(p.peak).toBeLessThanOrEqual(p.end);
      expect(p.end - p.start).toBeLessThan(8 * 60_000);
      expect(p.peakAlt).toBeGreaterThanOrEqual(10);
      for (const t of [p.start, p.peak, p.end]) {
        expect(altitude(site, t)).toBeGreaterThan(9.9);
        expect(altitude(site, t)).toBeLessThanOrEqual(p.peakAlt + 0.1);
        expect(sunAltitude(observerAt(site), t)).toBeLessThan(-4);
      }
      if (!p.endsInShadow) {
        const setting = altitude(site, p.end) < 10.1;
        const dawn = sunAltitude(observerAt(site), p.end) > -4.1;
        expect(setting || dawn).toBe(true);
      }
    }
  });

  it('fades out evening passes and lights up morning ones part-way', () => {
    // Shift the orbital plane so the passes fall in the evening, when the station flies into Earth's shadow.
    const all = [0, 60, 120, 180, 240, 300].flatMap((node) =>
      issPasses(exmoor, { ...OMM, RA_OF_ASC_NODE: node }, FROM, 5));
    const evening = all.filter((p) => new Date(p.start).getUTCHours() >= 12);
    const morning = all.filter((p) => new Date(p.start).getUTCHours() < 12);
    expect(evening.some((p) => p.endsInShadow)).toBe(true);
    expect(morning.length).toBeGreaterThan(0);
    expect(morning.filter((p) => new Date(p.start).getUTCHours() >= 4).every((p) => !p.endsInShadow)).toBe(true);
  });

  it('finds none from Svalbard, which the orbit never comes near', () => {
    expect(issPasses(longyearbyen, OMM, FROM, 10)).toEqual([]);
  });

  it('refuses malformed or stale elements', () => {
    const noEpoch = { ...OMM, EPOCH: undefined };
    for (const bad of [null, undefined, 'x', [], {}, noEpoch, { ...OMM, MEAN_MOTION: 'fast' }, { ...OMM, EPOCH: 'soon' }, { ...OMM, ECCENTRICITY: 2 }]) {
      expect(issPasses(exmoor, bad, FROM, 5)).toEqual([]);
    }
    expect(issPasses(exmoor, OMM, FROM + 20 * DAY, 5)).toEqual([]);
  });

  it('accepts numbers sent as text', () => {
    expect(issPasses(exmoor, { ...OMM, MEAN_MOTION: '15.5' }, FROM, 3)).toEqual(issPasses(exmoor, OMM, FROM, 3));
  });
});
