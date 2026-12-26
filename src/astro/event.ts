import { compassName, heightPhrase } from '../shared/compass';
import { dateKey, nightKey } from '../shared/time';
import type { Horizontal, Site, SkyEvent } from '../shared/types';
import { MINUTE } from './core';

export interface View {
  time: number;
  /** Null when the point of the event is the whole sky, not one spot in it. */
  look: Horizontal | null;
}

type EventDraft = Omit<SkyEvent, 'nightKey' | 'viewTime' | 'look' | 'visible'> & { view: View | null };

export function skyEvent(site: Site, { view, ...event }: EventDraft): SkyEvent {
  // A solar eclipse belongs to its own day; a morning one is not something to go out for the evening before.
  const keyOf = event.kind === 'solar-eclipse' ? dateKey : nightKey;
  return {
    ...event,
    time: Math.round(event.time / MINUTE) * MINUTE,
    nightKey: keyOf(view?.time ?? event.time, site.timeZone),
    viewTime: view?.time ?? null,
    look: view?.look ?? null,
    visible: view !== null,
  };
}

export function whereToLook({ alt, az }: Horizontal): string {
  if (alt >= 75) return heightPhrase(alt);
  return `${alt < 5 ? 'just above the horizon' : heightPhrase(alt)} in the ${compassName(az)}`;
}

export const utcDate = (time: number) => new Date(time).toISOString().slice(0, 10);

export function clockTime(time: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }).format(time);
}
