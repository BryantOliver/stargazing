import { describe, expect, it } from 'vitest';
import type { NightAstro, Site } from '../shared/types';
import { compassName, compassShort, heightPhrase } from '../shared/compass';
import { nightKey, zonedTime } from '../shared/time';
import { auroraOutlook, geomagneticLatitude } from './aurora';
import { project } from './projection';
import { parseSettings } from './settings';

const site = (lat: number, lon: number): Site => ({ name: 'x', lat, lon, elevationM: 0, timeZone: 'UTC', bortle: 4 });

describe('sky projection', () => {
  it('puts the direction faced at the bottom, with east on the left when facing south', () => {
    expect(project({ alt: 0, az: 180 }, 180)).toMatchObject({ y: expect.closeTo(1) });
    expect(project({ alt: 0, az: 90 }, 180).x).toBeCloseTo(-1);
    expect(project({ alt: 0, az: 90 }, 0).x).toBeCloseTo(1);
  });
  it('puts the zenith in the centre', () => {
    const p = project({ alt: 90, az: 123 }, 0);
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(0);
  });
});

describe('time zones', () => {
  it('uses the offset in force on each side of a clock change', () => {
    expect(new Date(zonedTime('2027-03-27', 12, 'Europe/London')).toISOString()).toBe('2027-03-27T12:00:00.000Z');
    expect(new Date(zonedTime('2027-03-28', 12, 'Europe/London')).toISOString()).toBe('2027-03-28T11:00:00.000Z');
  });
  it('counts the small hours as the night before', () => {
    expect(nightKey(Date.parse('2027-01-04T03:00:00Z'), 'Europe/London')).toBe('2027-01-03');
    expect(nightKey(Date.parse('2027-01-04T03:00:00Z'), 'Pacific/Auckland')).toBe('2027-01-04');
  });
});

describe('compass', () => {
  it('wraps around north', () => {
    expect(compassName(359)).toBe('north');
    expect(compassShort(-10)).toBe('N');
    expect(compassName(225)).toBe('south-west');
  });
  it('describes height with fists', () => {
    expect(heightPhrase(9)).toBe('1 fist above the horizon');
    expect(heightPhrase(31)).toBe('3 fists above the horizon');
    expect(heightPhrase(80)).toBe('almost overhead');
  });
});

describe('aurora', () => {
  const kp = (value: number) => [{ time: 1_000, kp: value }];
  const night = (time: number, sunAlt = -30) => ({ hours: [{ time, sunAlt }] }) as unknown as NightAstro;
  it('knows Tasmania is closer to the magnetic pole than its latitude suggests', () => {
    expect(geomagneticLatitude(-42.9, 147.3)).toBeLessThan(-48);
  });
  it('expects quiet aurora in Tromso and none in London', () => {
    expect(auroraOutlook(site(69.6, 18.9), kp(2), night(0))?.chance).toBe('likely');
    expect(auroraOutlook(site(51.5, 0), kp(2), night(0))?.chance).toBe('unlikely');
    expect(auroraOutlook(site(51.5, 0), kp(8), night(0))?.chance).not.toBe('unlikely');
  });
  it('says nothing beyond the forecast', () => {
    expect(auroraOutlook(site(51.5, 0), kp(2), night(9e9))).toBeNull();
  });
  it('says nothing under the midnight sun', () => {
    expect(auroraOutlook(site(78.2, 15.6), kp(8), night(0, 11))).toBeNull();
  });
});

describe('saved settings', () => {
  it('discards damaged data instead of crashing', () => {
    for (const raw of [null, '', '{', '3', '{"site":{"lat":999}}', '{"site":{"name":"a","lat":1,"lon":1,"elevationM":0,"timeZone":"Mars/Base","bortle":4}}']) {
      expect(parseSettings(raw).site).toBeNull();
    }
  });
  it('keeps a valid site', () => {
    expect(parseSettings(JSON.stringify({ site: site(1, 2), goal: 'planets', redLight: true, gear: 'telescope' })))
      .toEqual({ site: site(1, 2), goal: 'planets', redLight: true, gear: 'telescope' });
  });
});
