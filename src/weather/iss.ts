import { DAY, HOUR } from '../shared/time';
import { FAILURE_TEXT, ForecastError } from './errors';
import { getJson } from './http';
import { readStored, writeStored } from './storage';
import { asNumber, asRecord, type Json } from './validate';

const URL = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=JSON';
const KEY = 'nightwatch:iss:v1';
/** CelesTrak asks for infrequent polling, and the elements change only a few times a day. */
const REUSE_FOR = 6 * HOUR;
/** Pass times drift by minutes once elements are several days old. */
const FALLBACK_FOR = 3 * DAY;

function asElements(value: unknown): Json | null {
  const e = asRecord(value);
  return e && typeof e.EPOCH === 'string' && asNumber(e.MEAN_MOTION, 1, 20) !== null ? e : null;
}

function readSaved(maxAge: number): Json | null {
  const saved = asRecord(readStored(KEY));
  const fetchedAt = asNumber(saved?.fetchedAt);
  return fetchedAt !== null && Math.abs(Date.now() - fetchedAt) < maxAge ? asElements(saved?.elements) : null;
}

/** Orbital elements of the space station in CelesTrak's OMM JSON form. */
export async function loadIssElements(signal?: AbortSignal): Promise<unknown> {
  const fresh = readSaved(REUSE_FOR);
  if (fresh) return fresh;
  try {
    const body = await getJson(URL, 'space station', signal);
    const elements = asElements(Array.isArray(body) ? body[0] : null);
    if (!elements) throw new ForecastError('service', FAILURE_TEXT.service('space station'));
    writeStored(KEY, { fetchedAt: Date.now(), elements });
    return elements;
  } catch (error) {
    signal?.throwIfAborted();
    const older = readSaved(FALLBACK_FOR);
    if (older) return older;
    throw error;
  }
}
