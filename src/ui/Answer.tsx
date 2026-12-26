import { dateKey, HOUR } from '../shared/time';
import type { NightAstro, NightForecast, OutlookNight, Site, SkyEvent } from '../shared/types';
import { clock, morningOf, nightName, weekday } from './format';
import { MoonGlyph } from './MoonGlyph';
import { VERDICT_LABEL, VerdictMark } from './VerdictMark';

interface Props {
  site: Site;
  astro: NightAstro;
  night: NightForecast | null;
  outlook: OutlookNight | null;
  events: SkyEvent[];
  todayKey: string;
  waiting: boolean;
}

const CONFIDENCE = {
  high: 'Forecasts agree, so this is fairly certain.',
  medium: 'Forecasts partly agree. Check again closer to the time.',
  low: 'Too early to rely on. Treat this as a first hint.',
};

function headline({ site, night, outlook, waiting }: Props): string {
  if (waiting) return 'Checking the sky…';
  if (night?.window) {
    const allDay = night.window.end - night.window.start > 20 * HOUR;
    const hours = allDay ? 'any time: dark around the clock' : `${clock(night.window.start, site.timeZone)} to ${clock(night.window.end, site.timeZone)}`;
    if (night.verdict === 'poor') return `Only a slim chance, ${hours}`;
    return night.verdict === 'fair' ? `Worth a try, ${hours}` : `Go out ${hours}`;
  }
  if (night) return 'Not a night for stargazing';
  if (outlook) return `${Math.round(outlook.clearChance * 100)}% chance of a clear night`;
  return 'No weather forecast for this night';
}

export function Answer(props: Props) {
  const { site, astro, night, outlook, events, todayKey } = props;
  const morning = night?.window ? morningOf(night.window.start, astro.key, site.timeZone) : null;
  const t = (time: number | null) => (time === null ? 'none' : clock(time, site.timeZone));
  // The Moon can rise and set at any hour, so these need the day when they fall after midnight.
  const moonTime = (time: number | null) => {
    const day = time === null ? astro.key : dateKey(time, site.timeZone);
    return day === astro.key ? t(time) : `${t(time)} ${weekday(day)}`;
  };
  return (
    <section className="answer" aria-labelledby="answer-title">
      <div>
        <p className="when">{nightName(astro.key, todayKey)}{morning && `, ${morning}`}</p>
        <h1 id="answer-title">{headline(props)}</h1>
        {night && (
          <>
            <p className="verdict">
              <VerdictMark verdict={night.verdict} /> <strong>{VERDICT_LABEL[night.verdict]}, {night.score}/100.</strong>{' '}
              <span className="muted">{CONFIDENCE[night.confidence]}</span>
            </p>
            <ul className="reasons">
              {night.reasons.map((r) => <li key={r.text} className={r.tone}>{r.text}</li>)}
            </ul>
          </>
        )}
        {!night && outlook && <p className="muted">Hour-by-hour detail appears about 15 days ahead.</p>}
        {events.map((e) => (
          <p key={e.id} className="tonight-event"><strong>{e.title}.</strong> {e.detail}{e.warning && <em> {e.warning}</em>}</p>
        ))}
      </div>
      <dl className="facts">
        <div>
          <dt>Moon</dt>
          <dd><MoonGlyph longitude={astro.moon.phaseLongitude} south={site.lat < 0} size={22} /> {astro.moon.phaseName}, {Math.round(astro.moon.illumination * 100)}% lit</dd>
        </div>
        <div><dt>Moonrise</dt><dd>{moonTime(astro.moon.rise)}</dd></div>
        <div><dt>Moonset</dt><dd>{moonTime(astro.moon.set)}</dd></div>
        <div><dt>Sunset</dt><dd>{t(astro.sunset)}</dd></div>
        <div>
          <dt>Fully dark</dt>
          <dd>{astro.darkest !== 'astronomical' ? 'Not tonight' : astro.astroDusk === null || astro.astroDawn === null ? 'All night' : `${t(astro.astroDusk)} to ${t(astro.astroDawn)}`}</dd>
        </div>
        <div><dt>Sunrise</dt><dd>{t(astro.sunrise)}</dd></div>
      </dl>
    </section>
  );
}
