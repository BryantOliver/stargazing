import { Body, Constellation, Illumination, SearchMaxElongation, SearchRelativeLongitude } from 'astronomy-engine';
import { nightKey } from '../shared/time';
import type { Site, SkyEvent } from '../shared/types';
import { astroTime, bodyAt, epochMs, maxBy, MINUTE, moments, observerAt, sunAltitude } from './core';
import { skyEvent, utcDate, whereToLook, type View } from './event';
import { nightBounds } from './night';

const MIN_ALT = 7;

/** When the planet stands highest in a sky dark enough for it, on the night the event falls in. */
function highestView(site: Site, body: Body, eventTime: number, sunLimit: number): View | null {
  const observer = observerAt(site);
  const { start, end } = nightBounds(site, nightKey(eventTime, site.timeZone));
  const time = maxBy(moments(start, end, 10 * MINUTE), (t) => {
    if (sunAltitude(observer, t) > sunLimit) return null;
    const { alt } = bodyAt(body, observer, t, 'normal');
    return alt >= MIN_ALT ? alt : null;
  });
  if (time === null) return null;
  const { alt, az } = bodyAt(body, observer, time, 'normal');
  return { time, look: { alt, az } };
}

const lookSentence = (view: View | null) =>
  view?.look ? `Best here ${whereToLook(view.look)}.` : 'It does not get high enough in a dark sky here.';

interface Outer {
  body: Body;
  sunLimit: number;
  importance: 1 | 2 | 3;
  seeing: string;
}

const OUTER: Outer[] = [
  { body: Body.Mars, sunLimit: -6, importance: 3, seeing: 'an unmistakable steady orange light by eye, and at its best in a telescope' },
  { body: Body.Jupiter, sunLimit: -6, importance: 2, seeing: 'brilliant by eye, with up to four moons in steady binoculars' },
  { body: Body.Saturn, sunLimit: -6, importance: 2, seeing: 'a steady yellowish light by eye, and a small telescope shows the rings' },
  { body: Body.Uranus, sunLimit: -12, importance: 1, seeing: 'a faint star-like point in binoculars, once you know where to look' },
  { body: Body.Neptune, sunLimit: -12, importance: 1, seeing: 'a very faint point that needs a telescope and a chart' },
];

function oppositionEvents(site: Site, from: number, to: number): SkyEvent[] {
  return OUTER.flatMap(({ body, sunLimit, importance, seeing }) => {
    const time = epochMs(SearchRelativeLongitude(body, 0, astroTime(from)));
    if (time > to) return [];
    const view = highestView(site, body, time, sunLimit);
    const { raDeg, decDeg } = bodyAt(body, observerAt(site), time);
    const where = Constellation(raDeg / 15, decDeg).name;
    return [skyEvent(site, {
      id: `opposition-${body.toLowerCase()}-${utcDate(time)}`,
      kind: 'opposition',
      title: `${body} at opposition`,
      time,
      view,
      detail: `Opposite the Sun in ${where} and up for most of the night: ${seeing}. ${lookSentence(view)}`,
      importance: view ? importance : 1,
    })];
  });
}

const INNER = [{ body: Body.Mercury, sunLimit: -6 }, { body: Body.Venus, sunLimit: -4 }] as const;

function elongationEvents(site: Site, from: number, to: number): SkyEvent[] {
  return INNER.flatMap(({ body, sunLimit }) => {
    const events: SkyEvent[] = [];
    for (let next = SearchMaxElongation(body, astroTime(from)); epochMs(next.time) <= to;
      next = SearchMaxElongation(body, next.time.AddDays(10))) {
      const time = epochMs(next.time);
      const view = highestView(site, body, time, sunLimit);
      const evening = next.visibility === 'evening';
      const lit = Math.round(Illumination(body, next.time).phase_fraction * 100);
      events.push(skyEvent(site, {
        id: `elongation-${body.toLowerCase()}-${utcDate(time)}`,
        kind: 'elongation',
        title: `${body} at its farthest from the Sun in our sky`,
        time,
        view,
        detail: `${Math.round(next.elongation)} degrees from the Sun in the ${evening ? 'evening' : 'morning'} sky; ` +
          `a telescope shows it about ${lit}% lit. ` +
          (view?.look
            ? `Look ${whereToLook(view.look)} ${evening ? 'as dusk deepens' : 'before dawn brightens'}.`
            : lookSentence(null)),
        importance: view ? 2 : 1,
      }));
    }
    return events;
  });
}

export const planetEvents = (site: Site, from: number, to: number): SkyEvent[] =>
  [...oppositionEvents(site, from, to), ...elongationEvents(site, from, to)];
