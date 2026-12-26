import { useEffect, useId, useRef, useState } from 'react';
import type { Bortle, Site } from '../shared/types';
import { searchPlaces, zoneFor, type Place } from '../weather';
import { SKIES } from './skies';

type Spot = Omit<Site, 'bortle'>;

const fromPlace = (p: Place): Spot => ({
  name: p.name, lat: p.lat, lon: p.lon, elevationM: p.elevationM, timeZone: p.timeZone,
});

const locate = () =>
  new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 15_000, maximumAge: 600_000 }),
  );

export function SiteForm({ site, onSave }: { site: Site | null; onSave: (site: Site) => void }) {
  const id = useId();
  const [spot, setSpot] = useState<Spot | null>(site);
  const [bortle, setBortle] = useState<Bortle>(site?.bortle ?? 5);
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [message, setMessage] = useState('');
  const skyChoice = useRef<HTMLSelectElement>(null);
  // Counts choices, so that a slow location lookup cannot replace something picked after it.
  const choice = useRef(0);

  useEffect(() => {
    if (query.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(query.trim(), controller.signal).then(
        (found) => {
          setPlaces(found);
          setMessage(found.length ? '' : 'No match. Try a nearby town, or coordinates such as 51.48, -0.10.');
        },
        () => {
          if (!controller.signal.aborted) setMessage('Place search is unavailable. Check your connection and try again.');
        },
      );
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  const choose = (next: Spot) => {
    choice.current++;
    setSpot(next);
    setQuery('');
    setPlaces(null);
    setMessage(site ? 'Check that the sky setting below fits this place.' : '');
    skyChoice.current?.focus();
  };

  const pickFirst = () => {
    const first = places?.[0];
    if (first) choose(fromPlace(first));
    else if (places === null) setMessage('Still searching. Choose a place from the list when it appears.');
  };

  const locateMe = async () => {
    const mine = ++choice.current;
    setMessage('Finding you…');
    try {
      const { coords } = await locate();
      // Rounded to about 1 km: plenty for a forecast, and the exact spot is never stored.
      const lat = Number(coords.latitude.toFixed(2));
      const lon = Number(coords.longitude.toFixed(2));
      const zone = await zoneFor(lat, lon);
      if (choice.current === mine) choose({ name: 'My location', lat, lon, ...zone });
    } catch {
      if (choice.current === mine) setMessage('Your location was not available. Search for a place instead.');
    }
  };

  return (
    <form
      className="site-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (query.trim()) pickFirst();
        else if (spot) onSave({ ...spot, bortle });
      }}
    >
      <div className="field">
        <label htmlFor={`${id}-q`}>Where will you observe from?</label>
        <div className="row">
          <input
            id={`${id}-q`} type="search" autoComplete="off" placeholder="Town, postcode or coordinates"
            value={query} onChange={(e) => { setQuery(e.target.value); setPlaces(null); setMessage(''); }}
            onKeyDown={(e) => {
              // With no place chosen the submit button is off, and Enter would otherwise do nothing.
              if (e.key === 'Enter' && query.trim()) { e.preventDefault(); pickFirst(); }
            }}
          />
          <button type="button" onClick={() => void locateMe()}>Use my location</button>
        </div>
        {places && places.length > 0 && (
          <ul className="places">
            {places.map((p) => (
              <li key={`${p.lat},${p.lon},${p.name}`}>
                <button type="button" onClick={() => choose(fromPlace(p))}>
                  {p.name} <span className="muted">{p.region}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="fine" role="status">{message}</p>
        {spot && (
          <p className="chosen">
            <strong>{spot.name}</strong> <span className="muted">{spot.lat.toFixed(2)}, {spot.lon.toFixed(2)}</span>
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor={`${id}-b`}>How dark is the sky there?</label>
        <select ref={skyChoice} id={`${id}-b`} value={bortle} onChange={(e) => setBortle(Number(e.target.value) as Bortle)}>
          {SKIES.map((s) => <option key={s.bortle} value={s.bortle}>{s.label}</option>)}
        </select>
        <p className="fine">
          This is the Bortle scale. Not sure? Pick the closest description, or{' '}
          <a href="https://www.lightpollutionmap.info/" target="_blank" rel="noreferrer">check a light pollution map</a>.
        </p>
      </div>
      <button type="submit" className="primary" disabled={!spot}>{site ? 'Save' : 'Show my nights'}</button>
    </form>
  );
}
