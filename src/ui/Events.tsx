import { useState } from 'react';
import type { NightForecast, Site, SkyEvent } from '../shared/types';
import { clock, daysAway, morningOf, shortDate } from './format';
import { VERDICT_LABEL, VerdictMark } from './VerdictMark';

interface Props {
  events: SkyEvent[];
  site: Site;
  todayKey: string;
  nights: NightForecast[];
  onSelect: (key: string) => void;
}

function EventItem({ event, site, todayKey, nights, onSelect }: Omit<Props, 'events'> & { event: SkyEvent }) {
  const night = nights.find((n) => n.key === event.nightKey);
  const morning = event.viewTime === null ? null : morningOf(event.viewTime, event.nightKey, site.timeZone);
  const away = daysAway(event.nightKey, todayKey);
  const when = event.kind === 'solar-eclipse' && away === 'Tonight' ? 'Daytime' : away;
  return (
    <li className={event.importance === 3 ? 'major' : undefined}>
      <p className="event-date">{shortDate(event.nightKey)}<span>{when}</span></p>
      <div>
        <h3>{event.title}</h3>
        <p>{event.detail}</p>
        {event.warning && <p className="warning">{event.warning}</p>}
        {event.visible && event.viewTime !== null && (
          <p className="look">Best around {clock(event.viewTime, site.timeZone)}{morning && `, ${morning}`}.</p>
        )}
        {night && event.visible && event.kind !== 'solar-eclipse' && (
          <button type="button" className="link" onClick={() => onSelect(event.nightKey)}>
            <VerdictMark verdict={night.verdict} /> {VERDICT_LABEL[night.verdict]} forecast: see this night
          </button>
        )}
      </div>
    </li>
  );
}

const FIRST = 6;

export function Events({ events, ...rest }: Props) {
  const [all, setAll] = useState(false);
  const seen = events.filter((e) => e.visible);
  const unseen = events.filter((e) => !e.visible && e.importance > 1);
  return (
    <section aria-labelledby="events-title" className="events">
      <h2 id="events-title">Coming up</h2>
      {seen.length === 0 && <p className="muted">Nothing special in the next two months. Clear, Moon-free nights are still worth it.</p>}
      <ol>{(all ? seen : seen.slice(0, FIRST)).map((e) => <EventItem key={e.id} event={e} {...rest} />)}</ol>
      {seen.length > FIRST && (
        <button type="button" className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${seen.length}`}</button>
      )}
      {unseen.length > 0 && (
        <details>
          <summary>{unseen.length} more, not visible from {rest.site.name}</summary>
          <ol>{unseen.map((e) => <EventItem key={e.id} event={e} {...rest} />)}</ol>
        </details>
      )}
    </section>
  );
}
