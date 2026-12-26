import { describe, expect, it } from 'vitest';
import { HOUR } from '../shared/time';
import { horizontalAt, horizontalBatch, solarSystemAt } from './index';
import { limitingMagnitude, skyBrightness } from './skyglow';
import { burgos, london, sydney, utc } from './test-sites';

const POLARIS = [37.95, 89.26] as const;
const NOW = utc('2027-01-10T22:00');

describe('fixed stars', () => {
  it('keeps Polaris due north at about the latitude', () => {
    for (let h = 0; h < 24; h += 3) {
      const p = horizontalAt(london, ...POLARIS, NOW + h * HOUR, 'j2000');
      expect(Math.abs(p.alt - london.lat)).toBeLessThan(0.8);
      expect(Math.min(p.az, 360 - p.az)).toBeLessThan(1.3);
    }
    expect(horizontalAt(sydney, ...POLARIS, NOW, 'j2000').alt).toBeLessThan(-32);
  });

  it('carries J2000 places forward by precession', () => {
    // The equinox point drifts 46.1 arcseconds a year in right ascension and 20.04 in declination.
    const time = utc('2050-01-01T20:00');
    const moved = horizontalAt(burgos, (46.1 * 50) / 3600, (20.04 * 50) / 3600, time, 'ofdate');
    const j2000 = horizontalAt(burgos, 0, 0, time, 'j2000');
    expect(Math.abs(moved.alt - j2000.alt)).toBeLessThan(0.02);
    expect(Math.abs(moved.az - j2000.az)).toBeLessThan(0.03);
  });

  it('agrees between the batch and the independent single-point route', () => {
    const points: [number, number][] = [[101.29, -16.72], [213.92, 19.18], [279.23, 38.78], [95.99, -52.7]];
    const time = utc('2000-01-01T12:00');
    horizontalBatch(london, points, time).forEach((p, i) => {
      const [ra, dec] = points[i] ?? [0, 0];
      const single = horizontalAt(london, ra, dec, time, 'ofdate');
      expect(Math.abs(p.alt - single.alt)).toBeLessThan(0.02);
      expect(Math.abs(p.az - single.az)).toBeLessThan(0.03);
    });
  });
});

it('lists the Moon and seven planets, with Jupiter and Saturn together on 21 December 2020', () => {
  const bodies = solarSystemAt(london, utc('2020-12-21T17:00'));
  expect(bodies.map((b) => b.id)).toEqual(['moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']);
  const [jupiter, saturn] = [bodies[4], bodies[5]];
  expect(Math.abs((jupiter?.decDeg ?? 0) - (saturn?.decDeg ?? 99))).toBeLessThan(0.15);
  expect(jupiter?.az).toBeGreaterThan(210);
  expect(jupiter?.az).toBeLessThan(240);
  expect(jupiter?.magnitude).toBeCloseTo(-2, 0);
});

describe('sky glow', () => {
  const noMoon = { alt: -30, az: 0, phaseAngle: 90, illumination: 0.5 };
  const zenith = { alt: 90, az: 0 };

  it('brightens a dark sky to around 18 under a high full Moon', () => {
    expect(skyBrightness(1, -40, noMoon, zenith)).toBeCloseTo(22, 1);
    const moonlit = skyBrightness(1, -40, { alt: 45, az: 0, phaseAngle: 2, illumination: 1 }, zenith);
    expect(moonlit).toBeGreaterThan(17);
    expect(moonlit).toBeLessThan(19);
  });

  it('gives realistic naked-eye limits', () => {
    expect(limitingMagnitude(22)).toBeCloseTo(6.6, 1);
    expect(limitingMagnitude(18)).toBeLessThan(4.5);
  });
});
