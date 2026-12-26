import type { Goal, HourWeather, Site } from '../shared/types';
import { siteMag } from './brightness';
import { GOALS } from './goals';
import { clamp, ramp } from './math';

const PRISTINE_MAG = 21.9;
const CITY_MAG = 17;

/** Ensemble weight: a quarter for two days, then rising to 0.8 at day 10. */
const ensembleWeight = (leadHours: number) => 0.25 + 0.55 * ramp(leadHours, 48, 240);
/** With no ensemble, a lone model run fades instead towards a typical sky as it loses skill. */
const typicalWeight = (leadHours: number) => 0.8 * ramp(leadHours, 48, 240);
const TYPICAL_CLOUD = 60;

/** Members crowd towards fully clear and fully overcast. Fitted to live 51-member runs at three sites. */
const TOWARDS_EXTREME = 0.65;

/**
 * Mean total cloud across the ensemble, 0-100, to within about 5 points on average. The forecast carries only
 * the 10th and 90th percentiles and the share of members below 30%, so this averages the four groups they make.
 */
export function ensembleMeanCloud({ cloudP10: p10, cloudP90: p90, clearChance }: HourWeather): number | null {
  if (p10 === null || p90 === null || clearChance === null) return null;
  const clearShare = clamp(clearChance, 0.1, 0.9);
  const divide = clamp(30, p10, p90);
  const between = (extreme: number) => TOWARDS_EXTREME * extreme + (1 - TOWARDS_EXTREME) * divide;
  return 0.1 * p10 + (clearShare - 0.1) * between(p10) + (0.9 - clearShare) * between(p90) + 0.1 * p90;
}

/** Fog blocks the view as cloud does: fully by 300 m visibility, not at all from 5 km. */
export function fogFactor(visibilityM: number | null): number {
  return visibilityM === null ? 1 : ramp(Math.log(Math.max(1, visibilityM)), Math.log(300), Math.log(5000));
}

/** Fraction of the sky's light that gets through. This is the only place the ensemble is blended in. */
export function clearFactor(w: HourWeather, leadHours: number): number {
  const layered = 1 - (1 - w.cloudLow / 100) * (1 - (0.9 * w.cloudMid) / 100) * (1 - (0.7 * w.cloudHigh) / 100);
  // If the layers fall short of the total, the rest is at best thin cloud.
  const blocked = Math.max(layered, (0.7 * w.cloud) / 100);
  const ensemble = ensembleMeanCloud(w);
  const weight = ensemble === null ? typicalWeight(leadHours) : ensembleWeight(leadHours);
  return clamp(1 - (blocked * (1 - weight) + ((ensemble ?? TYPICAL_CLOUD) / 100) * weight), 0, 1) * fogFactor(w.visibilityM);
}

export function darkFactor(skyMag: number, site: Site, goal: Goal): number {
  const { glow, absoluteShare } = GOALS[goal];
  const lost = Math.max(0, siteMag(site.bortle) - skyMag);
  const relative = Math.exp(-((lost / glow.scale) ** glow.power));
  return relative * (1 - absoluteShare * (1 - ramp(skyMag, CITY_MAG, PRISTINE_MAG)));
}

/** Aerosol optical depth guessed from surface visibility and damp air, for when CAMS has none. */
function inferAerosol(w: HourWeather): number {
  const dry = w.visibilityM === null ? 0.12 : clamp(3000 / Math.max(1, w.visibilityM), 0.05, 1.5);
  return dry + 0.1 * ramp(w.humidity ?? 75, 75, 100);
}

export function transparencyFactor(w: HourWeather): number {
  const aerosol = w.aod ?? inferAerosol(w);
  // Magnitudes lost at the zenith beyond what clean air always takes.
  const extinction = 1.086 * aerosol + 0.006 * (w.pwvMm ?? 15);
  const column = Math.exp(-Math.max(0, extinction - 0.1) / 0.6);
  const surface = w.visibilityM === null ? 1 : ramp(Math.log(Math.max(1, w.visibilityM)), Math.log(500), Math.log(15_000));
  return Math.min(column, surface);
}

/** An estimate, not a measurement: how steady the air should be, from winds aloft, ground wind and lapse rate. */
export function seeingFactor(w: HourWeather, site: Site): number {
  const neutral = 0.55;
  const score = (value: number | null, best: number, worst: number) =>
    value === null ? neutral : 0.95 - 0.85 * ramp(value, best, worst);
  // The 850 hPa level is underground at high sites.
  const lowLevel = site.elevationM < 1400;
  const lapse = lowLevel && w.temp850C !== null && w.temp500C !== null ? w.temp850C - w.temp500C : null;
  return 0.45 * score(w.jetKmh, 40, 200)
    + 0.15 * score(lowLevel ? w.wind850Kmh : null, 20, 90)
    + 0.2 * score(w.windKmh, 8, 45)
    + 0.2 * score(lapse, 18, 32);
}

export function comfortFactor(w: HourWeather): number {
  const unknown = 0.9;
  const keep = (value: number | null, fine: number, bad: number, worst: number) =>
    value === null ? unknown : 1 - (1 - worst) * ramp(value, fine, bad);
  const dewGap = w.tempC === null || w.dewPointC === null ? null : w.tempC - w.dewPointC;
  return keep(w.windKmh, 10, 45, 0.4) * keep(w.gustKmh, 25, 70, 0.4) * keep(w.tempC, 8, -20, 0.4)
    * keep(dewGap, 4, 0.5, 0.7) * keep(w.precipProb, 5, 70, 0.3);
}

/** Planets this low or lower are lost in thick, trembling air or behind the skyline. */
export const PLANET_MIN_ALT = 10;

/** For the planets goal: how well placed the highest target is, from its altitude. */
export function placementFactor(planetAlt: number): number {
  return 0.4 * ramp(planetAlt, 0, PLANET_MIN_ALT) + 0.6 * ramp(planetAlt, PLANET_MIN_ALT, 25);
}

/** Highest score allowed when rain is likely or gusts are dangerous. */
export function hazardCap(w: HourWeather): number {
  return Math.min(100 - 80 * ramp(w.precipProb ?? 0, 30, 60), 100 - 80 * ramp(w.gustKmh ?? 0, 40, 60));
}
