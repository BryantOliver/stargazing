import { useState } from 'react';
import { HOUR } from '../shared/time';
import type { NightForecast, Site } from '../shared/types';
import { clock, hourOf } from './format';
import { useWidth } from './useWidth';

const LANES = { score: { top: 22, height: 76 }, cloud: { top: 124, height: 56 }, moon: { top: 206, height: 48 } };
const HEIGHT = 282;
const LEFT = 4;

/** 0 in daylight, 1 in full darkness. */
const darkness = (sunAlt: number) => Math.min(1, Math.max(0, (-sunAlt + 1) / 19));

export function NightStrip({ site, night, now }: { site: Site; night: NightForecast; now: number }) {
  const [ref, width] = useWidth<HTMLDivElement>(960);
  const [active, setActive] = useState<number | null>(null);
  const { astro } = night;

  const from = astro.sunset ?? astro.start;
  const to = astro.sunrise ?? astro.end;
  const inner = width - LEFT * 2;
  const x = (time: number) => LEFT + (Math.min(Math.max(time, from), to) - from) / (to - from) * inner;
  const sky = astro.hours.filter((h) => h.time > from - HOUR && h.time < to + HOUR);
  const rows = night.hours.flatMap((score) => {
    const weather = night.weather.find((w) => w.time === score.time);
    const at = sky.find((s) => s.time === score.time);
    return weather && at && score.time + HOUR > from && score.time < to ? [{ score, weather, sky: at }] : [];
  });

  const cloudY = (percent: number) => LANES.cloud.top + LANES.cloud.height * (1 - percent / 100);
  const moonY = (alt: number) => LANES.moon.top + LANES.moon.height * (1 - Math.max(0, alt) / 90);
  const line = (points: [number, number][]) => points.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join('');
  const cloudLine = line(rows.map((r) => [x(r.weather.time), cloudY(r.weather.cloud)]));
  const cloudFloor = LANES.cloud.top + LANES.cloud.height;
  const moonFloor = LANES.moon.top + LANES.moon.height;
  const labelEvery = Math.max(1, Math.ceil(44 / (inner / ((to - from) / HOUR))));
  const chosen = active === null ? null : rows[active] ?? null;

  const pick = (clientX: number, box: DOMRect) => {
    const time = from + ((clientX - box.left - LEFT) / inner) * (to - from);
    const index = rows.findIndex((r) => time >= r.score.time && time < r.score.time + HOUR);
    setActive(index < 0 ? null : index);
  };

  return (
    <section aria-labelledby="strip-title">
      <h2 id="strip-title">Through the night</h2>
      <div
        ref={ref} className="strip" tabIndex={0} role="group" aria-label="Hourly chart. Use the left and right arrow keys to read each hour. The same values are in the hour by hour table."
        onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
        // Lifting a finger also counts as leaving, and must not hide what was just tapped.
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null); }} onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          setActive((i) => Math.min(rows.length - 1, Math.max(0, i === null ? 0 : i + step)));
        }}
      >
        <svg width={width} height={HEIGHT} aria-hidden="true">
          <defs>
            <linearGradient id="dusk" x1="0" x2="1" y1="0" y2="0">
              {sky.map((h) => (
                <stop key={h.time} offset={(x(h.time) - LEFT) / inner} className="dusk" stopOpacity={1 - darkness(h.sunAlt)} />
              ))}
            </linearGradient>
          </defs>
          <rect x={LEFT} y={0} width={inner} height={moonFloor} fill="url(#dusk)" rx="6" />
          {night.window && (
            <rect className="window" x={x(night.window.start)} y={0} width={Math.max(2, x(night.window.end) - x(night.window.start))} height={moonFloor} rx="4" />
          )}
          <text className="lane" x={LEFT + 6} y={LANES.score.top - 8}>Score, higher is better</text>
          {rows.map(({ score }, i) => {
            const left = x(score.time);
            const right = x(score.time + HOUR);
            const h = Math.max(2, (score.score / 100) * LANES.score.height);
            return (
              <rect
                key={score.time} className={`hour ${score.usable ? 'usable' : ''} ${i === active ? 'active' : ''}`}
                x={left + 1} y={LANES.score.top + LANES.score.height - h} width={Math.max(1, right - left - 2)} height={h} rx="3"
              />
            );
          })}
          <text className="lane" x={LEFT + 6} y={LANES.cloud.top - 8}>Cloud, 0 to 100%</text>
          <line className="axis" x1={LEFT} x2={LEFT + inner} y1={cloudFloor} y2={cloudFloor} />
          {rows.length > 1 && (
            <>
              <path className="cloud-area" d={`${cloudLine}L${x(rows.at(-1)?.weather.time ?? to)} ${cloudFloor}L${x(rows[0]?.weather.time ?? from)} ${cloudFloor}Z`} />
              <path className="cloud-line" d={cloudLine} />
            </>
          )}
          <text className="lane" x={LEFT + 6} y={LANES.moon.top - 8}>Moon height, horizon to overhead</text>
          <line className="axis" x1={LEFT} x2={LEFT + inner} y1={moonFloor} y2={moonFloor} />
          <path className="moon-line" d={line(sky.map((h) => [x(h.time), moonY(h.moonAlt)]))} />
          {sky.filter((h, i) => i % labelEvery === 0 && h.time >= from && x(h.time) < width - 16).map((h) => (
            <text key={h.time} className="tick" x={x(h.time)} y={HEIGHT - 8} textAnchor={x(h.time) < 16 ? 'start' : 'middle'}>{hourOf(h.time, site.timeZone)}</text>
          ))}
          {now > from && now < to && <line className="now" x1={x(now)} x2={x(now)} y1={0} y2={moonFloor} />}
          {chosen && <line className="cross" x1={x(chosen.score.time + HOUR / 2)} x2={x(chosen.score.time + HOUR / 2)} y1={0} y2={moonFloor} />}
        </svg>
        {chosen && (
          <div className="tip" role="status" style={{ left: Math.max(0, Math.min(x(chosen.score.time) - 80, width - 190)) }}>
            <strong>{clock(chosen.score.time, site.timeZone)}: {Math.round(chosen.score.score)}/100</strong>
            <span><b>{Math.round(chosen.weather.cloud)}%</b> cloud{chosen.weather.cloudP10 !== null && chosen.weather.cloudP90 !== null && ` (${Math.round(chosen.weather.cloudP10)} to ${Math.round(chosen.weather.cloudP90)}% likely range)`}</span>
            <span>{chosen.sky.moonAlt > 0 ? <>Moon <b>{Math.round(chosen.sky.moonAlt)}°</b> up</> : 'Moon is down'}</span>
          </div>
        )}
      </div>
      <p className="fine">
        {night.window ? 'The outlined band is the recommended window. ' : ''}Lighter background means twilight.
      </p>
    </section>
  );
}
