import { useRef, useState } from 'react';
import { compassName, compassShort, heightPhrase } from '../shared/compass';
import type { Equipment, NightAstro, Site, Target } from '../shared/types';
import { horizontalAt, solarSystemAt } from '../astro';
import { clock } from './format';
import { SkyMap } from './SkyMap';

const STEP = 10 * 60_000;
const SHOWN = 8;
const GEAR: Record<Equipment, string> = { eye: 'Naked eye', binoculars: 'Binoculars', telescope: 'Telescope' };
const GEAR_ORDER: Equipment[] = ['eye', 'binoculars', 'telescope'];

/** The Moon and bright planets are easy by eye, even though optics show more. */
const easyByEye = (t: Target) => t.kind === 'moon' || (t.kind === 'planet' && t.magnitude !== null && t.magnitude < 3);
const needs = (t: Target): Equipment => (easyByEye(t) ? 'eye' : t.equipment);
const gearText = (t: Target) =>
  easyByEye(t) && t.equipment !== 'eye' ? `Visible by eye, better with ${t.equipment === 'telescope' ? 'a telescope' : 'binoculars'}` : GEAR[t.equipment];

const FACINGS = [{ az: 0, label: 'North' }, { az: 90, label: 'East' }, { az: 180, label: 'South' }, { az: 270, label: 'West' }];

interface Props {
  site: Site;
  astro: NightAstro;
  targets: Target[];
  window: { start: number; end: number };
  now: number;
  gear: Equipment;
  onGear: (gear: Equipment) => void;
}

const snap = (time: number) => Math.round(time / STEP) * STEP;
const quarter = (az: number) => (Math.round(az / 90) % 4) * 90;

export function SkyPanel({ site, astro, targets, window, now, gear, onGear }: Props) {
  const from = snap(astro.sunset ?? astro.start);
  const to = snap(astro.sunrise ?? astro.end);
  // Follows the clock, or the recommended window, until the user moves the slider.
  const [moved, setTime] = useState<number | null>(null);
  const time = moved ?? (now > from && now < to ? snap(now) : snap(window.start));
  const map = useRef<HTMLDivElement>(null);
  const [facing, setFacing] = useState(site.lat >= 0 ? 180 : 0);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  const allowed = targets.filter((t) => GEAR_ORDER.indexOf(needs(t)) <= GEAR_ORDER.indexOf(gear));
  const shown = all ? allowed : allowed.slice(0, SHOWN);
  const chosen = targets.find((t) => t.id === chosenId) ?? null;
  // Planets drift, so their place comes from the ephemeris at the slider time.
  const body = chosen && solarSystemAt(site, time).find((b) => b.id === chosen.id);
  const position = chosen && (body ?? horizontalAt(site, chosen.raDeg, chosen.decDeg, time, 'j2000'));

  const show = (t: Target) => {
    setChosenId(t.id);
    setTime(snap(t.bestTime));
    setFacing(quarter(t.best.az));
    // On a phone the map sits above the list, out of sight.
    map.current?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <section aria-labelledby="sky-title">
      <h2 id="sky-title">Where to look</h2>
      <div className="sky">
        <div className="map-side" ref={map}>
          <SkyMap site={site} time={time} facing={facing} marked={chosen && position ? { name: chosen.name, alt: position.alt, az: position.az } : null} />
          <div className="map-controls">
            <label className="slider">
              <span>Sky at <strong>{clock(time, site.timeZone)}</strong></span>
              <input
                type="range" min={from} max={to} step={STEP} value={time} aria-valuetext={clock(time, site.timeZone)}
                onChange={(e) => setTime(Number(e.target.value))}
              />
            </label>
            <fieldset className="segments small">
              <legend>Facing</legend>
              {FACINGS.map((f) => (
                <label key={f.az}>
                  <input type="radio" name="facing" checked={facing === f.az} onChange={() => setFacing(f.az)} />
                  <span>{f.label}</span>
                </label>
              ))}
            </fieldset>
          </div>
          <p className="fine" aria-live="polite">
            {chosen && position
              ? position.alt > 0
                ? `${chosen.name} at ${clock(time, site.timeZone)}: ${compassName(position.az)}, ${heightPhrase(position.alt)}.`
                : `${chosen.name} is below the horizon at ${clock(time, site.timeZone)}.`
              : 'The way you face is at the bottom edge; the centre is straight up. A fist at arm’s length is about 10°.'}
          </p>
        </div>
        <div>
          <fieldset className="segments small">
            <legend>I have</legend>
            {GEAR_ORDER.map((g) => (
              <label key={g}>
                <input type="radio" name="gear" checked={gear === g} onChange={() => onGear(g)} />
                <span>{g === 'eye' ? 'Just my eyes' : GEAR[g]}</span>
              </label>
            ))}
          </fieldset>
          {shown.length === 0 && <p className="muted">Nothing suitable is well placed on this night.</p>}
          <ol className="targets">
            {shown.map((t) => (
              <li key={t.id}>
                <button type="button" aria-pressed={t.id === chosenId} onClick={() => show(t)}>
                  <span className="bearing"><b>{compassShort(t.best.az)}</b>{Math.round(t.best.alt)}°</span>
                  <span className="about">
                    <strong>{t.name}</strong>
                    <span>{t.blurb}</span>
                    <small>Best at {clock(t.bestTime, site.timeZone)}, {compassName(t.best.az)}, {heightPhrase(t.best.alt)}. {gearText(t)}.</small>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {allowed.length > SHOWN && (
            <button type="button" className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${allowed.length}`}</button>
          )}
        </div>
      </div>
    </section>
  );
}
