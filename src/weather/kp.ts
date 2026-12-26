import type { KpPoint } from '../shared/types';
import { getJson } from './http';
import { asNumber, asRecord, type Json } from './validate';

const URL = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json';

/** NOAA used to send a header row followed by rows of strings, and now sends objects. */
function toRecords(rows: unknown[]): (Json | null)[] {
  const [header, ...rest] = rows;
  if (!Array.isArray(header)) return rows.map(asRecord);
  const names = header.map((h) => String(h).toLowerCase());
  return rest.map((row) => (Array.isArray(row) ? Object.fromEntries(names.map((name, i) => [name, row[i]])) : null));
}

function toPoint(row: Json | null): KpPoint | null {
  // NOAA marks the current UTC day as estimated, although most of it is still to come.
  if (!row || (row.observed !== 'predicted' && row.observed !== 'estimated') || typeof row.time_tag !== 'string') return null;
  // The tag is UTC but does not say so, and Date.parse would take it as local time.
  const time = Date.parse(`${row.time_tag.replace(' ', 'T').replace(/Z$/, '')}Z`);
  const raw = typeof row.kp === 'string' && row.kp.trim() !== '' ? Number(row.kp) : row.kp;
  const kp = asNumber(raw, 0, 9);
  return Number.isNaN(time) || kp === null ? null : { time, kp };
}

/** Three-hour K values for today and the days ahead, oldest first. Measured past values are left out. */
export async function loadKp(signal?: AbortSignal): Promise<KpPoint[]> {
  const body = await getJson(URL, 'aurora forecast', signal);
  if (!Array.isArray(body)) return [];
  return toRecords(body).map(toPoint).filter((p) => p !== null).sort((a, b) => a.time - b.time);
}
