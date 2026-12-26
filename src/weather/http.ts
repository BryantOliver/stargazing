import { FAILURE_TEXT, ForecastError, type FailureKind } from './errors';

const TIMEOUT_MS = 25_000;

function failure(kind: FailureKind, service: string, cause?: unknown): ForecastError {
  return new ForecastError(kind, FAILURE_TEXT[kind](service), { cause });
}

/** Fetches JSON with its own timeout. If the caller aborts, rejects with the caller's abort reason. */
export async function getJson(url: string, service: string, signal?: AbortSignal): Promise<unknown> {
  signal?.throwIfAborted();
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  let body: string;
  try {
    response = await fetch(url, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    body = await response.text();
  } catch (error) {
    signal?.throwIfAborted();
    throw failure(timeout.aborted ? 'timeout' : 'offline', service, error);
  }
  if (response.status === 429) throw failure('rate-limited', service);
  if (!response.ok) throw failure('service', service);
  try {
    return JSON.parse(body);
  } catch (error) {
    throw failure('service', service, error);
  }
}
