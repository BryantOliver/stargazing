import type { Goal, HourScore, HourSky, HourWeather, Site } from '../shared/types';
import { skyMagnitude } from './brightness';
import {
  clearFactor, comfortFactor, darkFactor, hazardCap, placementFactor, PLANET_MIN_ALT, seeingFactor, transparencyFactor,
} from './factors';
import { GOALS } from './goals';

export const MOSTLY_CLEAR = 0.5;
const MIN_USABLE_SCORE = 30;

/** `leadHours` is how far ahead of the forecast's issue this hour is. */
export function scoreHour(weather: HourWeather, sky: HourSky, site: Site, goal: Goal, leadHours: number): HourScore {
  const { weights, sunLimit } = GOALS[goal];
  const skyMag = skyMagnitude(sky, site.bortle);
  const factors = {
    clear: clearFactor(weather, leadHours),
    dark: darkFactor(skyMag, site, goal),
    transparency: transparencyFactor(weather),
    seeing: seeingFactor(weather, site),
    comfort: comfortFactor(weather),
  };
  const quality = 1
    - weights.transparency * (1 - factors.transparency)
    - weights.seeing * (1 - factors.seeing)
    - weights.comfort * (1 - factors.comfort);
  const placement = goal === 'planets' ? placementFactor(sky.planetAlt) : 1;
  const score = Math.min(100 * factors.clear * factors.dark * quality * placement, hazardCap(weather));
  return {
    time: weather.time,
    score,
    factors,
    skyMag,
    hazeEstimated: weather.aod === null,
    usable: sky.sunAlt <= sunLimit && factors.clear >= MOSTLY_CLEAR && score >= MIN_USABLE_SCORE
      && (goal !== 'planets' || sky.planetAlt > PLANET_MIN_ALT),
  };
}
