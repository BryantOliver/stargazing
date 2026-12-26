import { Seasons } from 'astronomy-engine';
import { DAY } from '../shared/time';
import type { Site, SkyEvent } from '../shared/types';
import { conjunctionEvents } from './conjunctions';
import { epochMs } from './core';
import { eclipseEvents } from './eclipses';
import { skyEvent } from './event';
import { moonPhaseEvents } from './moon-events';
import { planetEvents } from './planet-events';
import { showerEvents } from './showers';

/** Nearer the equator than this, night length barely changes through the year. */
const TROPICS = 10;

function seasonEvents(site: Site, from: number, to: number): SkyEvent[] {
  const events: SkyEvent[] = [];
  const solstice = (longNights: boolean) =>
    Math.abs(site.lat) < TROPICS ? 'Nights change little in length this close to the equator.'
      : longNights ? 'The longest nights of the year here: the most hours for stargazing.'
        : 'The shortest nights of the year here: little or no true darkness at high latitudes.';
  const north = site.lat >= 0;
  const equinox = (nightsGrow: boolean) => 'Day and night are close to equal everywhere. ' +
    (Math.abs(site.lat) < TROPICS ? 'Nights change little in length this close to the equator.'
      : `From here on, your nights get ${nightsGrow ? 'longer' : 'shorter'}.`);

  for (let year = new Date(from).getUTCFullYear(); year <= new Date(to).getUTCFullYear(); year++) {
    const s = Seasons(year);
    const all = [
      { month: 'march', title: 'March equinox', at: s.mar_equinox, detail: equinox(!north) },
      { month: 'june', title: 'June solstice', at: s.jun_solstice, detail: solstice(!north) },
      { month: 'september', title: 'September equinox', at: s.sep_equinox, detail: equinox(north) },
      { month: 'december', title: 'December solstice', at: s.dec_solstice, detail: solstice(north) },
    ];
    for (const { month, title, at, detail } of all) {
      const time = epochMs(at);
      if (time < from || time > to) continue;
      events.push(skyEvent(site, { id: `season-${month}-${year}`, kind: 'season', title, time, view: null, detail, importance: 1 }));
    }
  }
  return events;
}

export function upcomingEvents(site: Site, from: number, days: number): SkyEvent[] {
  const to = from + days * DAY;
  // Something that peaked earlier today can still be worth going out for tonight.
  const since = from - DAY;
  const events = [moonPhaseEvents, planetEvents, conjunctionEvents, showerEvents, seasonEvents]
    .flatMap((find) => find(site, since, to))
    .filter((event) => event.time >= from || (event.viewTime ?? 0) >= from);
  return [...events, ...eclipseEvents(site, from, to)].sort((a, b) => a.time - b.time);
}
