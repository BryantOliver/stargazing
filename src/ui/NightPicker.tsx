import type { NightForecast, OutlookNight } from '../shared/types';
import { clock, dayOfMonth, longDate, shortDate, weekday } from './format';
import { MoonGlyph } from './MoonGlyph';
import { VERDICT_LABEL, VerdictMark } from './VerdictMark';

interface Props {
  nights: NightForecast[];
  outlook: OutlookNight[];
  selected: string;
  todayKey: string;
  timeZone: string;
  south: boolean;
  onSelect: (key: string) => void;
}

const bestOf = (nights: NightForecast[]) =>
  nights.reduce<NightForecast | null>((best, n) => (n.window && (!best || n.score > best.score) ? n : best), null);

export function NightPicker({ nights, outlook, selected, todayKey, timeZone, south, onSelect }: Props) {
  const best = bestOf(nights);
  const worthIt = best !== null && best.score >= 35;
  return (
    <section aria-labelledby="nights-title" className="nights">
      <h2 id="nights-title">
        {worthIt && best.window ? (
          <>
            Best night ahead:{' '}
            <button type="button" className="link" onClick={() => onSelect(best.key)}>
              {best.key === todayKey ? 'tonight' : longDate(best.key)}
            </button>
            <span className="muted"> {clock(best.window.start, timeZone)} to {clock(best.window.end, timeZone)}</span>
          </>
        ) : (
          `No good night in the next ${nights.length} so far`
        )}
      </h2>
      <ol className="night-row">
        {nights.map((n) => (
          <li key={n.key}>
            <button
              type="button" aria-pressed={n.key === selected} onClick={() => onSelect(n.key)}
              className={`night ${n.verdict} ${n.confidence}`}
            >
              <span className="wd">{n.key === todayKey ? 'Tonight' : weekday(n.key)} </span>
              <span className="dom">{dayOfMonth(n.key)} </span>
              <span className="track"><span className="fill" style={{ height: `${Math.max(3, n.score)}%` }} /></span>
              <span className="num"><VerdictMark verdict={n.verdict} />{n.score}</span>
              <span className="sr">
                {` out of 100: ${VERDICT_LABEL[n.verdict]}, ${n.confidence} confidence, Moon ${Math.round(n.astro.moon.illumination * 100)}% lit`}
              </span>
              <MoonGlyph longitude={n.astro.moon.phaseLongitude} south={south} />
            </button>
          </li>
        ))}
      </ol>
      <p className="fine legend">
        <span><VerdictMark verdict="excellent" /> Excellent</span>
        <span><VerdictMark verdict="good" /> Good</span>
        <span><VerdictMark verdict="fair" /> Fair</span>
        <span><VerdictMark verdict="poor" /> Poor</span>
        <span>Paler bars are less certain.</span>
      </p>
      {outlook.length > 0 && (
        <details className="outlook">
          <summary>Further ahead: {shortDate(outlook[0]?.key ?? todayKey)} to {shortDate(outlook.at(-1)?.key ?? todayKey)}</summary>
          <p className="fine">Too far out for hours. This is the share of forecast runs that show a mostly clear night, next to the Moon.</p>
          <ol className="outlook-row">
            {outlook.map((n) => {
              const percent = Math.round(n.clearChance * 100);
              return (
                <li key={n.key}>
                  <button type="button" aria-pressed={n.key === selected} onClick={() => onSelect(n.key)}>
                    <span className="wd">{weekday(n.key)} {dayOfMonth(n.key)}</span>
                    <span className="bar"><span style={{ width: `${percent}%` }} /></span>
                    <span className="num">{percent}%<span className="sr"> chance of clear sky</span></span>
                    <MoonGlyph longitude={n.astro.moon.phaseLongitude} south={south} size={14} />
                  </button>
                </li>
              );
            })}
          </ol>
        </details>
      )}
    </section>
  );
}
