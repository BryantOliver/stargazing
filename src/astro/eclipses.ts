import {
  Body, EclipseKind, GeoVector, KM_PER_AU, NextGlobalSolarEclipse, NextLunarEclipse, SearchGlobalSolarEclipse,
  SearchLocalSolarEclipse, SearchLunarEclipse, type LunarEclipseInfo, type Observer,
} from 'astronomy-engine';
import { DAY } from '../shared/time';
import type { Site, SkyEvent } from '../shared/types';
import {
  acosDeg, asinDeg, astroTime, bodyAt, cosDeg, epochMs, maxBy, MINUTE, moments, observerAt, separation, sinDeg,
} from './core';
import { clockTime, skyEvent, utcDate, whereToLook } from './event';

const capitalised = (kind: EclipseKind) => kind.charAt(0).toUpperCase() + kind.slice(1);

const SUN_RADIUS_KM = 695_700;
const MOON_RADIUS_KM = 1_737.4;
/** Earth's mean radius plus the depth of air that is opaque to sunlight in an eclipse. */
const EARTH_SHADOW_RADIUS_KM = 6_459;

/** Half of the penumbral stage in which a careful observer can notice the shading. */
const PENUMBRAL_HALF_WINDOW = 30;
/** Penumbral magnitude below which nobody sees a change, and below which it is not worth listing at all. */
const NOTICEABLE = 0.6;
const NEGLIGIBLE = 0.3;

/** Fraction of the Moon's diameter inside the penumbra at the peak. */
function penumbralMagnitude({ peak }: LunarEclipseInfo): number {
  const sun = GeoVector(Body.Sun, peak, true);
  const moon = GeoVector(Body.Moon, peak, true);
  const toSun = sun.Length();
  const alongSun = (sun.x * moon.x + sun.y * moon.y + sun.z * moon.z) / toSun;
  const offAxisKm = Math.sqrt(Math.max(0, moon.Length() ** 2 - alongSun ** 2)) * KM_PER_AU;
  const penumbraKm = EARTH_SHADOW_RADIUS_KM + (-alongSun / toSun) * (SUN_RADIUS_KM + EARTH_SHADOW_RADIUS_KM);
  return (penumbraKm + MOON_RADIUS_KM - offAxisKm) / (2 * MOON_RADIUS_KM);
}

function lunarDetail(site: Site, eclipse: LunarEclipseInfo): string {
  if (eclipse.kind === EclipseKind.Penumbral) {
    return 'Only the faint outer shadow touches the Moon, so expect a slight greyness on one side at most.';
  }
  const observer = observerAt(site);
  const peak = epochMs(eclipse.peak);
  const [begin, end] = [peak - eclipse.sd_partial * MINUTE, peak + eclipse.sd_partial * MINUTE];
  const up = (t: number) => bodyAt(Body.Moon, observer, t, 'normal').alt > 0;
  const horizonNote = !up(begin) ? ' The Moon rises here with the eclipse already under way.'
    : !up(end) ? ' The Moon sets here before it is over.' : '';
  const peakNote = up(peak) ? '' : ' The deepest part comes while it is below your horizon.';
  const span = `Earth's dark shadow is on the Moon from ${clockTime(begin, site.timeZone)} to ${clockTime(end, site.timeZone)}`;

  if (eclipse.kind === EclipseKind.Total) {
    const half = eclipse.sd_total * MINUTE;
    const seenTotal = moments(peak - half, peak + half, 2 * MINUTE).some(up);
    return `${span}, ` + (seenTotal
      ? `and covers it completely for ${Math.round(eclipse.sd_total * 2)} minutes, usually turning it a dim coppery colour.`
      : 'but only the partial stages can be seen from here.') + horizonNote;
  }
  return `${span}, covering up to ${Math.round(eclipse.obscuration * 100)}% of its face.${horizonNote}${peakNote}`;
}

function shallowEvent(site: Site, { peak }: LunarEclipseInfo): SkyEvent {
  return skyEvent(site, {
    id: `lunar-eclipse-${utcDate(epochMs(peak))}`,
    kind: 'lunar-eclipse',
    title: 'Penumbral lunar eclipse',
    time: epochMs(peak),
    view: null,
    detail: 'Only part of the Moon enters Earth\'s faint outer shadow, so it will look like any other full Moon.',
    importance: 1,
  });
}

function lunarEvent(site: Site, eclipse: LunarEclipseInfo): SkyEvent {
  if (eclipse.kind === EclipseKind.Penumbral && penumbralMagnitude(eclipse) < NOTICEABLE) return shallowEvent(site, eclipse);
  const observer = observerAt(site);
  const peak = epochMs(eclipse.peak);
  const penumbral = eclipse.kind === EclipseKind.Penumbral;
  const half = (penumbral ? Math.min(PENUMBRAL_HALF_WINDOW, eclipse.sd_penum) : eclipse.sd_partial) * MINUTE;
  // Built outwards from the peak, so an eclipse seen whole is viewed exactly at its peak.
  const times = moments(0, half, 2 * MINUTE).flatMap((d) => [peak - d, peak + d]);
  // As near the peak as possible, though worth waiting a while for a Moon that is only just rising.
  const time = maxBy(times, (t) => {
    const { alt } = bodyAt(Body.Moon, observer, t, 'normal');
    return alt > 0 ? -Math.abs(t - peak) / MINUTE - Math.max(0, 3 - alt) * 10 : null;
  });
  const look = time === null ? null : bodyAt(Body.Moon, observer, time, 'normal');
  return skyEvent(site, {
    id: `lunar-eclipse-${utcDate(peak)}`,
    kind: 'lunar-eclipse',
    title: `${capitalised(eclipse.kind)} lunar eclipse`,
    time: peak,
    view: time === null || !look ? null : { time, look: { alt: look.alt, az: look.az } },
    detail: time === null || !look
      ? 'The Moon is below the horizon here while it happens.'
      : `${lunarDetail(site, eclipse)} Look ${whereToLook(look)}. It is safe to watch without any filter.`,
    importance: time === null || penumbral ? 1 : eclipse.kind === EclipseKind.Total ? 3 : 2,
  });
}

interface Eclipse {
  event: SkyEvent;
  end: number;
}

function lunarEclipses(site: Site, from: number, to: number): Eclipse[] {
  const eclipses: Eclipse[] = [];
  for (let e = SearchLunarEclipse(astroTime(from)); epochMs(e.peak) <= to; e = NextLunarEclipse(e.peak)) {
    if (e.kind === EclipseKind.Penumbral && penumbralMagnitude(e) < NEGLIGIBLE) continue;
    eclipses.push({ event: lunarEvent(site, e), end: epochMs(e.peak) + (e.sd_partial || e.sd_penum) * MINUTE });
  }
  return eclipses;
}

/** Fraction of the Sun's disc area hidden by the Moon, as seen from the site. */
function sunCovered(observer: Observer, time: number): number {
  const sun = bodyAt(Body.Sun, observer, time);
  const moon = bodyAt(Body.Moon, observer, time);
  const s = asinDeg(SUN_RADIUS_KM / (sun.distanceAu * KM_PER_AU));
  const m = asinDeg(MOON_RADIUS_KM / (moon.distanceAu * KM_PER_AU));
  const d = separation(sun.raDeg, sun.decDeg, moon.raDeg, moon.decDeg);
  if (d >= s + m) return 0;
  if (d <= Math.abs(s - m)) return m >= s ? 1 : (m / s) ** 2;
  const sunAngle = 2 * acosDeg((d * d + s * s - m * m) / (2 * d * s));
  const moonAngle = 2 * acosDeg((d * d + m * m - s * s) / (2 * d * m));
  const segment = (radius: number, angle: number) => (radius ** 2 / 2) * ((angle * Math.PI) / 180 - 2 * sinDeg(angle / 2) * cosDeg(angle / 2));
  return (segment(s, sunAngle) + segment(m, moonAngle)) / (Math.PI * s * s);
}

const SOLAR_WARNING = 'Never look at the Sun without certified solar filters (ISO 12312-2 eclipse glasses). ' +
  'Binoculars, telescopes and cameras need a proper solar filter over the front, or they will blind you in an instant.';

function hiddenSolarEvent(site: Site, kind: EclipseKind, peak: number): SkyEvent {
  return skyEvent(site, {
    id: `solar-eclipse-${utcDate(peak)}`,
    kind: 'solar-eclipse',
    title: `${capitalised(kind)} solar eclipse elsewhere`,
    time: peak,
    view: null,
    detail: 'This one cannot be seen from here: the Moon misses the Sun, or the Sun is below the horizon.',
    importance: 1,
    warning: SOLAR_WARNING,
  });
}

function solarEclipse(site: Site, globalKind: EclipseKind, globalPeak: number): Eclipse {
  const hidden = { event: hiddenSolarEvent(site, globalKind, globalPeak), end: globalPeak };
  const observer = observerAt(site);
  const local = SearchLocalSolarEclipse(astroTime(globalPeak - DAY / 2), observer);
  if (Math.abs(epochMs(local.peak.time) - globalPeak) > DAY / 2) return hidden;

  const [begin, end] = [epochMs(local.partial_begin.time), epochMs(local.partial_end.time)];
  const candidates = [epochMs(local.peak.time), ...moments(begin, end, MINUTE)];
  const time = maxBy(candidates, (t) => {
    const covered = sunCovered(observer, t);
    return covered > 0 && bodyAt(Body.Sun, observer, t, 'normal').alt > 0 ? covered : null;
  });
  if (time === null) return hidden;

  const { alt, az } = bodyAt(Body.Sun, observer, time, 'normal');
  const covered = sunCovered(observer, time);
  const central = local.total_begin && local.total_end &&
    time >= epochMs(local.total_begin.time) && time <= epochMs(local.total_end.time)
    ? { kind: local.kind, seconds: Math.round((epochMs(local.total_end.time) - epochMs(local.total_begin.time)) / 1000) }
    : null;
  const duration = central && `${Math.floor(central.seconds / 60)} min ${central.seconds % 60} s`;
  // Rounding must never promise totality to someone just outside the path.
  const percent = Math.max(1, Math.min(99, Math.round(covered * 100)));

  const elsewhere = globalKind === EclipseKind.Partial ? '' : ` (${globalKind} elsewhere)`;
  const what = central?.kind === EclipseKind.Total ? `The Sun is completely hidden for about ${duration ?? ''} around ${clockTime(time, site.timeZone)}`
    : central ? `A ring of Sun is left showing for about ${duration ?? ''} around ${clockTime(time, site.timeZone)}`
      : `At most ${percent}% of the Sun's face is covered, at ${clockTime(time, site.timeZone)}`;
  const event = skyEvent(site, {
    id: `solar-eclipse-${utcDate(globalPeak)}`,
    kind: 'solar-eclipse',
    title: central ? `${capitalised(central.kind)} solar eclipse` : `Partial solar eclipse${elsewhere}`,
    time: globalPeak,
    view: { time, look: { alt, az } },
    detail: `${what}, with the Sun ${whereToLook({ alt, az })}. ` +
      `It runs from ${clockTime(begin, site.timeZone)} to ${clockTime(end, site.timeZone)}.`,
    importance: central || covered >= 0.5 ? 3 : covered >= 0.05 ? 2 : 1,
    warning: SOLAR_WARNING,
  });
  return { event, end };
}

function solarEclipses(site: Site, from: number, to: number): Eclipse[] {
  const eclipses: Eclipse[] = [];
  for (let e = SearchGlobalSolarEclipse(astroTime(from)); epochMs(e.peak) <= to; e = NextGlobalSolarEclipse(e.peak)) {
    eclipses.push(solarEclipse(site, e.kind, epochMs(e.peak)));
  }
  return eclipses;
}

/** Eclipses that peak before `to` and are not over by `from`, so one in progress stays listed until it ends. */
export function eclipseEvents(site: Site, from: number, to: number): SkyEvent[] {
  const since = from - DAY;
  return [...lunarEclipses(site, since, to), ...solarEclipses(site, since, to)]
    .filter(({ end }) => end >= from)
    .map(({ event }) => event);
}
