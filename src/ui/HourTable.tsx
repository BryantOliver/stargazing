import { useState } from 'react';
import { HOUR } from '../shared/time';
import type { HourScore, HourWeather, NightForecast, Site } from '../shared/types';
import { clock, longDate } from './format';

type Cell = { text: string; good: number | null };
interface Row { label: string; key?: true; hint?: string; cell: (w: HourWeather, s: HourScore) => Cell }

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const number = (value: number | null, good: (v: number) => number, digits = 0): Cell =>
  value === null ? { text: '–', good: null } : { text: value.toFixed(digits).replace(/^-(0(?:\.0+)?)$/, '$1'), good: clamp(good(value)) };
const factor = (value: number): Cell => ({ text: String(Math.round(value * 100)), good: value });

const ROWS: Row[] = [
  { label: 'Score', key: true, cell: (_, s) => ({ text: String(Math.round(s.score)), good: s.score / 100 }) },
  { label: 'Cloud %', key: true, cell: (w) => number(w.cloud, (v) => 1 - v / 100) },
  { label: 'Low cloud %', cell: (w) => number(w.cloudLow, (v) => 1 - v / 100) },
  { label: 'Middle cloud %', cell: (w) => number(w.cloudMid, (v) => 1 - v / 100) },
  { label: 'High cloud %', cell: (w) => number(w.cloudHigh, (v) => 1 - v / 100) },
  { label: 'Chance of clear %', hint: 'Share of forecast runs with under 30% cloud', cell: (w) => number(w.clearChance === null ? null : w.clearChance * 100, (v) => v / 100) },
  { label: 'Darkness', key: true, hint: 'Compared with the best your site can do: twilight and moonlight lower it', cell: (_, s) => factor(s.factors.dark) },
  { label: 'Sky brightness', hint: 'Magnitude per square arcsecond, larger is darker', cell: (_, s) => ({ text: s.skyMag.toFixed(1), good: clamp((s.skyMag - 16) / 6) }) },
  { label: 'Clean air', key: true, hint: 'Low haze, smoke, dust and moisture', cell: (_, s) => ({ ...factor(s.factors.transparency), text: `${Math.round(s.factors.transparency * 100)}${s.hazeEstimated ? '*' : ''}` }) },
  { label: 'Haze (AOD)', hint: 'Aerosol optical depth. Under 0.1 is very clean, over 0.4 is hazy', cell: (w) => number(w.aod, (v) => 1 - v / 0.6, 2) },
  { label: 'Steady air', hint: 'Estimated from wind and stability. Matters for planets', cell: (_, s) => factor(s.factors.seeing) },
  { label: 'Rain chance %', key: true, cell: (w) => number(w.precipProb, (v) => 1 - v / 60) },
  { label: 'Temperature °C', key: true, cell: (w) => ({ ...number(w.tempC, () => 0), good: null }) },
  { label: 'Dew margin °C', hint: 'Temperature above the dew point. Under 2 means wet optics', cell: (w) => number(w.tempC === null || w.dewPointC === null ? null : w.tempC - w.dewPointC, (v) => v / 6, 1) },
  { label: 'Wind km/h', cell: (w) => number(w.windKmh, (v) => 1 - v / 45) },
];

export function HourTable({ site, night }: { site: Site; night: NightForecast }) {
  const [all, setAll] = useState(false);
  const from = night.astro.sunset ?? night.astro.start;
  const to = night.astro.sunrise ?? night.astro.end;
  const hours = night.hours.flatMap((score) => {
    const weather = night.weather.find((w) => w.time === score.time);
    return weather && score.time + HOUR > from && score.time < to ? [{ score, weather }] : [];
  });
  const inWindow = (time: number) => night.window !== null && time + HOUR > night.window.start && time < night.window.end;
  return (
    <section aria-labelledby="hours-title">
      <h2 id="hours-title">Hour by hour</h2>
      <div className="scroller" tabIndex={0} role="region" aria-label="Hourly conditions, scrolls sideways">
        <table>
          <caption className="sr">Conditions for each hour of the night of {longDate(night.key)}</caption>
          <thead>
            <tr>
              <th scope="col">Time</th>
              {hours.map(({ score }) => <th key={score.time} scope="col" className={inWindow(score.time) ? 'in' : undefined}>{clock(score.time, site.timeZone)}</th>)}
            </tr>
          </thead>
          <tbody>
            {ROWS.filter((row) => all || row.key).map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}{row.hint && <small>{row.hint}</small>}</th>
                {hours.map(({ score, weather }) => {
                  const { text, good } = row.cell(weather, score);
                  return <td key={score.time} data-step={good === null ? undefined : Math.round(good * 5)}>{text}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="link more" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? 'Show the main rows only' : 'Show cloud layers, haze, steadiness, dew and wind'}
      </button>
      <p className="fine">
        Brighter cells are better for stargazing.
        {hours.some((h) => h.score.hazeEstimated) && ' * Haze is not forecast this far ahead, so it is inferred from visibility and humidity.'}
      </p>
    </section>
  );
}
