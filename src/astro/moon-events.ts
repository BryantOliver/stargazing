import { Body, NextMoonQuarter, SearchMoonQuarter } from 'astronomy-engine';
import { nightKey } from '../shared/time';
import type { Site, SkyEvent } from '../shared/types';
import { astroTime, bodyAt, epochMs, maxBy, MINUTE, moments, observerAt, sunAltitude } from './core';
import { skyEvent, utcDate, whereToLook } from './event';
import { nightBounds } from './night';

const STEP = 10 * MINUTE;

function newMoon(site: Site, time: number): SkyEvent {
  const observer = observerAt(site);
  const { start, end } = nightBounds(site, nightKey(time, site.timeZone));
  const darkest = maxBy(moments(start, end, STEP), (t) => {
    const sun = sunAltitude(observer, t);
    return sun < -12 ? -sun : null;
  });
  return skyEvent(site, {
    id: `new-moon-${utcDate(time)}`,
    kind: 'moon-phase',
    title: 'New Moon',
    time,
    view: darkest === null ? null : { time: darkest, look: null },
    detail: darkest === null
      ? 'The Moon is out of the way, but the Sun does not go far enough below the horizon here for a dark sky.'
      : 'No moonlight for a few nights either side: the best time of the month for galaxies, nebulae and the Milky Way.',
    importance: darkest === null ? 1 : 2,
  });
}

function fullMoon(site: Site, time: number): SkyEvent {
  const observer = observerAt(site);
  const { start, end } = nightBounds(site, nightKey(time, site.timeZone));
  const highest = maxBy(moments(start, end, STEP), (t) => {
    const { alt } = bodyAt(Body.Moon, observer, t, 'normal');
    return alt > 0 && sunAltitude(observer, t) < 0 ? alt : null;
  });
  const look = highest === null ? null : bodyAt(Body.Moon, observer, highest, 'normal');
  return skyEvent(site, {
    id: `full-moon-${utcDate(time)}`,
    kind: 'moon-phase',
    title: 'Full Moon',
    time,
    view: highest === null || !look ? null : { time: highest, look: { alt: look.alt, az: look.az } },
    detail: look
      ? `Up for most of the night, and highest ${whereToLook(look)}. Its glare hides faint objects, so choose planets and double stars.`
      : 'The full Moon stays below the horizon here.',
    importance: 1,
  });
}

export function moonPhaseEvents(site: Site, from: number, to: number): SkyEvent[] {
  const events: SkyEvent[] = [];
  for (let q = SearchMoonQuarter(astroTime(from)); epochMs(q.time) <= to; q = NextMoonQuarter(q)) {
    if (q.quarter === 0) events.push(newMoon(site, epochMs(q.time)));
    if (q.quarter === 2) events.push(fullMoon(site, epochMs(q.time)));
  }
  return events;
}
