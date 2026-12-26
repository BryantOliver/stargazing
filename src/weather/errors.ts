export type FailureKind = 'offline' | 'timeout' | 'rate-limited' | 'service';

export const FAILURE_TEXT: Record<FailureKind, (service: string) => string> = {
  offline: (s) => `Could not reach the ${s} service. Check your internet connection and try again.`,
  timeout: (s) => `The ${s} service took too long to answer. Try again in a moment.`,
  'rate-limited': (s) => `The free ${s} service has had too many requests from this connection. Try again later.`,
  service: (s) => `The ${s} service is having problems. Try again in a few minutes.`,
};

/** A failure whose message can be shown to the user as it is. */
export class ForecastError extends Error {
  override readonly name = 'ForecastError';
  readonly kind: FailureKind;

  constructor(kind: FailureKind, message: string, options?: ErrorOptions) {
    super(message, options);
    this.kind = kind;
  }
}
