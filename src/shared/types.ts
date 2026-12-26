/**
 * The contract between modules. Every time is epoch milliseconds (UTC); every angle is degrees;
 * azimuth is measured from true north through east. `null` means "not available", never zero.
 */

export type Bortle = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface Site {
  name: string;
  lat: number;
  lon: number;
  elevationM: number;
  /** IANA zone. All calendar dates and clock times shown to the user are in this zone. */
  timeZone: string;
  bortle: Bortle;
}

/** What the user is going out for. It changes how much moonlight and seeing matter. */
export type Goal = 'general' | 'deep-sky' | 'planets';

// ---------------------------------------------------------------- weather

export interface HourWeather {
  time: number;
  /** Percent of sky covered, 0-100. */
  cloud: number;
  cloudLow: number;
  cloudMid: number;
  cloudHigh: number;
  /** 10th and 90th percentile of total cloud across ensemble members and models. */
  cloudP10: number | null;
  cloudP90: number | null;
  /** Fraction 0-1 of ensemble members and models with total cloud below 30%. */
  clearChance: number | null;
  visibilityM: number | null;
  humidity: number | null;
  tempC: number | null;
  dewPointC: number | null;
  windKmh: number | null;
  gustKmh: number | null;
  precipProb: number | null;
  /** Precipitable water, mm. */
  pwvMm: number | null;
  /** 250 hPa wind. */
  jetKmh: number | null;
  wind850Kmh: number | null;
  temp850C: number | null;
  temp500C: number | null;
  /** Aerosol optical depth at 550 nm: haze, smoke and dust in the whole column. */
  aod: number | null;
  /** Surface dust, ug/m3. */
  dust: number | null;
  /** Surface PM2.5, ug/m3. */
  pm25: number | null;
}

/** Long-range point. Only chances are meaningful at this range, so no hourly detail is offered. */
export interface OutlookPoint {
  time: number;
  meanCloud: number;
  clearChance: number;
}

export type SourceId = 'forecast' | 'ensemble' | 'outlook' | 'air';

export interface Forecast {
  fetchedAt: number;
  /** Hourly, ascending, about 15 days. */
  hours: HourWeather[];
  /** Six-hourly, ascending, to about 34 days. */
  outlook: OutlookPoint[];
  /** Sources that failed. The app still works, and says what is missing. */
  missing: SourceId[];
}

// ---------------------------------------------------------------- sky

export interface HourSky {
  time: number;
  sunAlt: number;
  moonAlt: number;
  moonAz: number;
  /** 0-1 */
  moonIllum: number;
  /** 0 = full, 180 = new */
  moonPhaseAngle: number;
  /** Altitude of the highest of the Moon, Venus, Mars, Jupiter and Saturn. Negative when all are down. */
  planetAlt: number;
}

export type DarknessLevel = 'astronomical' | 'nautical' | 'civil' | 'none';

export interface NightAstro {
  /** Local calendar date of the evening, YYYY-MM-DD in the site zone. */
  key: string;
  /** Local noon to the next local noon. */
  start: number;
  end: number;
  sunset: number | null;
  civilDusk: number | null;
  nauticalDusk: number | null;
  astroDusk: number | null;
  astroDawn: number | null;
  nauticalDawn: number | null;
  civilDawn: number | null;
  sunrise: number | null;
  /** Darkest stage reached at any time in the night. */
  darkest: DarknessLevel;
  moon: {
    /** 0-1 at the middle of the night */
    illumination: number;
    phaseName: string;
    /** 0-360: 0 new, 90 first quarter, 180 full, 270 last quarter */
    phaseLongitude: number;
    /** First rise and first set inside [start, end), if any. */
    rise: number | null;
    set: number | null;
  };
  /** One entry per whole UTC hour in [start, end). Zones with half-hour offsets still align with the forecast. */
  hours: HourSky[];
}

export interface Horizontal {
  alt: number;
  az: number;
}

export type TargetKind =
  | 'planet' | 'moon' | 'galaxy' | 'nebula' | 'cluster' | 'star' | 'double-star' | 'constellation' | 'milky-way';

export type Equipment = 'eye' | 'binoculars' | 'telescope';

export interface Target {
  id: string;
  name: string;
  kind: TargetKind;
  /** J2000 for fixed objects; of-date for solar-system bodies. Degrees. */
  raDeg: number;
  decDeg: number;
  magnitude: number | null;
  equipment: Equipment;
  /** One plain sentence: what the user will actually see. */
  blurb: string;
  /** Best moment inside the requested window, and where to look then. */
  bestTime: number;
  best: Horizontal;
  /** 0-100, how rewarding this is on this night at this site. */
  rank: number;
}

export type EventKind =
  | 'meteor-shower' | 'moon-phase' | 'conjunction' | 'opposition' | 'elongation'
  | 'lunar-eclipse' | 'solar-eclipse' | 'season';

export interface SkyEvent {
  id: string;
  kind: EventKind;
  title: string;
  /** Moment of the event (peak, exact phase, closest approach). */
  time: number;
  /** Local evening date on which to go out for it, matching NightAstro.key. Daytime events (solar eclipses) carry their own local date. */
  nightKey: string;
  /** Best local viewing moment, if it can be seen from the site. */
  viewTime: number | null;
  look: Horizontal | null;
  visible: boolean;
  /** One or two plain sentences: what happens and how to see it here. */
  detail: string;
  /** 1 minor, 2 worth a look, 3 plan around it */
  importance: 1 | 2 | 3;
  /** Safety line. Always set for solar eclipses. */
  warning?: string;
}

export interface IssPass {
  start: number;
  peak: number;
  end: number;
  startAz: number;
  peakAz: number;
  peakAlt: number;
  endAz: number;
  /** True when the station fades into Earth's shadow before it sets. */
  endsInShadow: boolean;
}

/** NOAA planetary K index. */
export interface KpPoint {
  time: number;
  kp: number;
}

// ---------------------------------------------------------------- scoring

export type Verdict = 'excellent' | 'good' | 'fair' | 'poor';
export type Confidence = 'high' | 'medium' | 'low';

export interface HourScore {
  time: number;
  /** 0-100 overall */
  score: number;
  /** Each 0-1, 1 is ideal. */
  factors: { clear: number; dark: number; transparency: number; seeing: number; comfort: number };
  /** Estimated zenith sky brightness, mag per square arcsecond; larger is darker. */
  skyMag: number;
  /** True when there was no aerosol forecast and haze was inferred from visibility and humidity. */
  hazeEstimated: boolean;
  usable: boolean;
}

export interface Reason {
  tone: 'good' | 'bad' | 'info';
  text: string;
}

export interface NightForecast {
  key: string;
  astro: NightAstro;
  /** Same hours as astro.hours where forecast data exists. */
  weather: HourWeather[];
  hours: HourScore[];
  score: number;
  verdict: Verdict;
  confidence: Confidence;
  window: { start: number; end: number; score: number } | null;
  reasons: Reason[];
}

export interface OutlookNight {
  key: string;
  astro: NightAstro;
  clearChance: number;
  meanCloud: number;
  /** Chance of clear sky combined with moonlight and hours of darkness, 0-100. */
  promise: number;
}
