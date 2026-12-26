import type { Verdict } from '../shared/types';

export const VERDICT_LABEL: Record<Verdict, string> = { excellent: 'Excellent', good: 'Good', fair: 'Fair', poor: 'Poor' };

/** Shape as well as colour, so the verdict never depends on colour alone. */
export function VerdictMark({ verdict }: { verdict: Verdict }) {
  return (
    <svg className={`mark ${verdict}`} viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      {verdict === 'excellent' && <path d="M8 .8l2 4.9 5.2.4-4 3.4 1.3 5.1L8 11.8l-4.5 2.8 1.3-5.1-4-3.4L6 5.7z" />}
      {verdict === 'good' && <circle cx="8" cy="8" r="6.5" />}
      {verdict === 'fair' && <><path d="M8 1.5a6.5 6.5 0 0 0 0 13z" /><circle cx="8" cy="8" r="6" className="ring" /></>}
      {verdict === 'poor' && <path d="M3 3l10 10M13 3L3 13" className="cross" />}
    </svg>
  );
}
