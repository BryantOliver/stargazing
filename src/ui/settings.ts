import { useCallback, useEffect, useState } from 'react';
import type { Equipment, Goal, Site } from '../shared/types';

export interface Settings {
  site: Site | null;
  goal: Goal;
  redLight: boolean;
  gear: Equipment;
}

const KEY = 'nightwatch.settings.v1';
const DEFAULTS: Settings = { site: null, goal: 'general', redLight: false, gear: 'eye' };

function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function isSite(value: unknown): value is Site {
  if (!value || typeof value !== 'object') return false;
  const s = value as Record<string, unknown>;
  const within = (n: unknown, limit: number) => typeof n === 'number' && Math.abs(n) <= limit;
  return (
    typeof s.name === 'string' && within(s.lat, 90) && within(s.lon, 180) && within(s.elevationM, 9000) &&
    isTimeZone(s.timeZone) && Number.isInteger(s.bortle) && Number(s.bortle) >= 1 && Number(s.bortle) <= 9
  );
}

export function parseSettings(raw: string | null): Settings {
  try {
    const v = JSON.parse(raw ?? 'null') as Record<string, unknown> | null;
    return {
      site: isSite(v?.site) ? v.site : null,
      goal: v?.goal === 'deep-sky' || v?.goal === 'planets' ? v.goal : 'general',
      redLight: v?.redLight === true,
      gear: v?.gear === 'binoculars' || v?.gear === 'telescope' ? v.gear : 'eye',
    };
  } catch {
    return DEFAULTS;
  }
}

export function readSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return DEFAULTS;
  }
}

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const [settings, setSettings] = useState(readSettings);
  useEffect(() => {
    // Another tab may have changed the place; without this, the next change here would undo it.
    const sync = (e: StorageEvent) => { if (e.key === KEY) setSettings(parseSettings(e.newValue)); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Storage can be blocked. The choice still holds for this visit.
      }
      return next;
    });
  }, []);
  return [settings, update];
}
