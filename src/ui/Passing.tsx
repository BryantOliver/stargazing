import { compassName, heightPhrase } from '../shared/compass';
import type { IssPass, KpPoint, NightAstro, Site } from '../shared/types';
import { auroraOutlook, darkSpan } from './aurora';
import { clock } from './format';

interface Props {
  site: Site;
  astro: NightAstro;
  passes: IssPass[];
  iss: unknown;
  kp: KpPoint[] | null | undefined;
}

const CHANCE = {
  likely: 'Aurora is likely if the sky is clear.',
  possible: 'Aurora is possible low on the horizon.',
  unlikely: 'Aurora is unlikely here.',
};

function route(p: IssPass): string {
  const [from, top, to] = [p.startAz, p.peakAz, p.endAz].map(compassName);
  const ending = p.endsInShadow ? 'fades into shadow' : 'sinks from view';
  if (from === top && top === to) return `Stays in the ${top}, ${heightPhrase(p.peakAlt)} at most, then ${ending}.`;
  return `Appears in the ${from}, is highest in the ${top} (${heightPhrase(p.peakAlt)}), then ${ending} in the ${to}.`;
}

export function Passing({ site, astro, passes, iss, kp }: Props) {
  const everDark = darkSpan(astro) !== null;
  const aurora = kp ? auroraOutlook(site, kp, astro) : null;
  return (
    <div>
      <section aria-labelledby="iss-title">
        <h2 id="iss-title">Space station</h2>
        {iss === null && <p className="muted">Loading the orbit…</p>}
        {iss === undefined && <p className="muted">Orbit data is unavailable right now.</p>}
        {iss != null && passes.length === 0 && <p className="muted">No visible passes on this night.</p>}
        <ul className="passes">
          {passes.map((p) => (
            <li key={p.start}>
              <strong>{clock(p.start, site.timeZone)}</strong> for {Math.max(1, Math.round((p.end - p.start) / 60_000))} min.{' '}
              {route(p)}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="aurora-title">
        <h2 id="aurora-title">Aurora</h2>
        {kp === null && <p className="muted">Loading space weather…</p>}
        {kp === undefined && <p className="muted">Space weather is unavailable right now.</p>}
        {kp && !aurora && (
          <p className="muted">{everDark ? 'Aurora is only forecast about 3 days ahead.' : 'The sky stays too light to see aurora on this night.'}</p>
        )}
        {aurora && (
          <p>
            <strong>{CHANCE[aurora.chance]}</strong>{' '}
            Activity peaks near Kp {aurora.peakKp.toFixed(0)} around {clock(aurora.peakTime, site.timeZone)}.
            {aurora.chance === 'unlikely'
              ? aurora.neededKp <= 9 ? ` You would need about Kp ${Math.ceil(aurora.neededKp)}.` : ' It does not reach this latitude.'
              : ` Face ${aurora.direction}, away from lights.`}
          </p>
        )}
      </section>
    </div>
  );
}
