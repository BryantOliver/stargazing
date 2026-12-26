import { useCallback, useEffect, useState } from 'react';
import type { Forecast, KpPoint, Site } from '../shared/types';
import { isStale, loadForecast, loadIssElements, loadKp, readCached } from '../weather';

interface ForecastState {
  forecast: Forecast | null;
  loading: boolean;
  error: string | null;
}

const RECHECK_MS = 5 * 60_000;

export function useNow(stepMs: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), stepMs);
    return () => clearInterval(id);
  }, [stepMs]);
  return now;
}

/** Shows the cached forecast at once, refreshes when stale, and keeps the old one if a refresh fails. */
export function useForecast(site: Site): ForecastState & { refresh: () => void; request: number } {
  const [state, setState] = useState<ForecastState>(() => ({ forecast: readCached(site), loading: false, error: null }));
  const [request, setRequest] = useState(0);
  const fetchedAt = state.forecast?.fetchedAt ?? 0;

  useEffect(() => {
    const controller = new AbortController();
    const cached = readCached(site);
    if (cached && request === 0 && !isStale(cached, Date.now())) return;
    setState((s) => ({ ...s, loading: true, error: null }));
    loadForecast(site, controller.signal).then(
      (forecast) => setState({ forecast, loading: false, error: null }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : 'The forecast could not be loaded.';
        setState((s) => ({ ...s, loading: false, error: message }));
      },
    );
    return () => controller.abort();
  }, [site, request]);

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - fetchedAt > 60 * 60_000) setRequest((n) => n + 1);
    }, RECHECK_MS);
    return () => clearInterval(id);
  }, [fetchedAt]);

  const refresh = useCallback(() => setRequest((n) => n + 1), []);
  return { ...state, refresh, request };
}

/** Optional extras, fetched again with each forecast request. `null` while loading, `undefined` when unavailable. */
export function useExtras(request: number): { kp: KpPoint[] | null | undefined; iss: unknown } {
  const [kp, setKp] = useState<KpPoint[] | null | undefined>(null);
  const [iss, setIss] = useState<unknown>(null);
  useEffect(() => {
    const controller = new AbortController();
    const unlessAborted = (apply: () => void) => () => {
      if (!controller.signal.aborted) apply();
    };
    loadKp(controller.signal).then(setKp, unlessAborted(() => setKp(undefined)));
    loadIssElements(controller.signal).then(setIss, unlessAborted(() => setIss(undefined)));
    return () => controller.abort();
  }, [request]);
  return { kp, iss };
}
