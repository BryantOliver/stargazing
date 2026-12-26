import { useEffect, useMemo, useRef, useState } from 'react';
import { buildNight, findTargets, issPasses, upcomingEvents } from '../astro';
import { lastDarkEnd, scoreNight, scoreOutlook } from '../scoring';
import { addDays, HOUR, nightKey } from '../shared/time';
import type { Equipment, Goal, NightAstro, NightForecast, OutlookNight, Site, SourceId } from '../shared/types';
import { Answer } from './Answer';
import { Events } from './Events';
import { ago } from './format';
import { HourTable } from './HourTable';
import { NightPicker } from './NightPicker';
import { NightStrip } from './NightStrip';
import { Passing } from './Passing';
import { SkyPanel } from './SkyPanel';
import { useExtras, useForecast, useNow } from './useForecast';

const NIGHTS = 35;
const EVENT_DAYS = 60;

const MISSING: Record<SourceId, string> = {
  forecast: 'hourly weather',
  ensemble: 'forecast agreement, so confidence is less certain',
  outlook: 'weeks 3 to 5',
  air: 'haze, so it is estimated from visibility and humidity',
};

/** Once the last dark hour has gone, "tonight" means the coming evening. */
function tonight(site: Site, goal: Goal, now: number): string {
  const key = nightKey(now, site.timeZone);
  return now >= lastDarkEnd(buildNight(site, key), goal) ? addDays(key, 1) : key;
}

/** Hours worth looking up in: the recommended window, or failing that the darkest part of the night. */
function lookWindow(astro: NightAstro, night: NightForecast | null) {
  if (night?.window) return night.window;
  const start = astro.astroDusk ?? astro.nauticalDusk ?? astro.civilDusk ?? astro.sunset ?? astro.start;
  const end = astro.astroDawn ?? astro.nauticalDawn ?? astro.civilDawn ?? astro.sunrise ?? astro.end;
  return { start, end };
}

interface Props {
  site: Site;
  goal: Goal;
  gear: Equipment;
  onGear: (gear: Equipment) => void;
}

export function Planner({ site, goal, gear, onGear }: Props) {
  const now = useNow(60_000);
  const { forecast, loading, error, refresh, request } = useForecast(site);
  const { kp, iss } = useExtras(request);
  const [picked, setPicked] = useState<string | null>(null);
  const main = useRef<HTMLElement>(null);
  const top = useRef<HTMLDivElement>(null);

  // After the welcome form is replaced by this page, keyboard focus would be left on nothing.
  useEffect(() => {
    if (document.activeElement === document.body) main.current?.focus({ preventScroll: true });
  }, []);

  // Scores only need to move on every ten minutes; the clock label moves every minute.
  const scoreNow = Math.floor(now / 600_000) * 600_000;
  const todayKey = useMemo(() => tonight(site, goal, scoreNow), [site, goal, scoreNow]);
  const skies = useMemo(
    () => Array.from({ length: NIGHTS }, (_, i) => buildNight(site, addDays(todayKey, i))),
    [site, todayKey],
  );

  const { nights, outlook } = useMemo(() => {
    const hourly: NightForecast[] = [];
    const later: OutlookNight[] = [];
    for (const astro of forecast ? skies : []) {
      if (!forecast) break;
      const night = scoreNight(astro, forecast, site, goal, scoreNow);
      if (night) hourly.push(night);
      else {
        const chance = scoreOutlook(astro, forecast, site);
        if (chance) later.push(chance);
      }
    }
    return { nights: hourly, outlook: later };
  }, [skies, forecast, site, goal, scoreNow]);

  const selectedKey = picked !== null && skies.some((s) => s.key === picked) ? picked : todayKey;
  const astro = skies.find((s) => s.key === selectedKey);
  const night = nights.find((n) => n.key === selectedKey) ?? null;
  const chance = outlook.find((n) => n.key === selectedKey) ?? null;

  const targets = useMemo(
    () => (astro ? findTargets(site, astro, lookWindow(astro, night), goal) : []),
    [site, astro, night, goal],
  );
  // Reaches back half a day, so that something under way this morning is still listed.
  const events = useMemo(() => upcomingEvents(site, scoreNow - 12 * HOUR, EVENT_DAYS), [site, scoreNow]);
  const select = (key: string) => {
    setPicked(key);
    top.current?.scrollIntoView({ block: 'nearest' });
  };
  const passes = useMemo(
    () => (iss && astro ? issPasses(site, iss, astro.start, 1).filter((p) => p.end > scoreNow) : []),
    [site, iss, astro, scoreNow],
  );

  if (!astro) return null;
  const tonightEvents = events.filter((e) => e.nightKey === selectedKey && e.visible && e.kind !== 'solar-eclipse');
  const ahead = events.filter((e) => e.nightKey >= todayKey || Math.max(e.time, e.viewTime ?? 0) > now - 2 * HOUR);

  return (
    <main ref={main} tabIndex={-1}>
      <p className="status" role="status">
        {loading && !forecast && 'Loading the forecast…'}
        {forecast && `Forecast updated ${ago(forecast.fetchedAt, now)}${loading ? ', refreshing…' : ''}`}
        {!loading && <button type="button" className="link" onClick={refresh}>Refresh</button>}
      </p>
      {error && (
        <p className="notice" role="alert">
          {error} {forecast ? 'Showing the last forecast you loaded.' : 'The sky map and events below still work.'}
        </p>
      )}
      {forecast && forecast.missing.length > 0 && (
        <p className="notice">Not available right now: {forecast.missing.map((id) => MISSING[id]).join('; ')}.</p>
      )}

      <div ref={top}>
        <Answer
          site={site} astro={astro} night={night} outlook={chance} events={tonightEvents}
          todayKey={todayKey} waiting={loading && !forecast}
        />
      </div>
      {nights.length > 0 && (
        <NightPicker nights={nights} outlook={outlook} selected={selectedKey} todayKey={todayKey} timeZone={site.timeZone} south={site.lat < 0} onSelect={select} />
      )}
      {night && <NightStrip site={site} night={night} now={now} />}
      <SkyPanel key={selectedKey} site={site} astro={astro} targets={targets} window={lookWindow(astro, night)} now={now} gear={gear} onGear={onGear} />
      {night && <HourTable site={site} night={night} />}
      <div className="pair">
        <Events events={ahead} site={site} todayKey={todayKey} nights={nights} onSelect={select} />
        <Passing site={site} astro={astro} passes={passes} iss={iss} kp={kp} />
      </div>
      <footer>
        <p>
          Weather by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> (CC BY 4.0), using ECMWF, NOAA
          and national models; haze from CAMS. Aurora from NOAA SWPC. Station orbit from CelesTrak. Meteor data from the
          International Meteor Organization. Star map from d3-celestial.
        </p>
        <p>Steadiness of the air is an estimate from wind and stability, not a measurement.</p>
      </footer>
    </main>
  );
}
