import type { Goal, Site } from '../shared/types';
import { SKY_NAMES } from './skies';

const GOALS: { id: Goal; label: string; hint: string }[] = [
  { id: 'general', label: 'Everything', hint: 'A balanced night under the stars' },
  { id: 'deep-sky', label: 'Faint objects', hint: 'Galaxies, nebulae, the Milky Way: needs a dark, Moon-free sky' },
  { id: 'planets', label: 'Planets & Moon', hint: 'Moonlight matters little; steady air matters more' },
];

interface Props {
  site: Site | null;
  goal: Goal;
  redLight: boolean;
  onGoal: (goal: Goal) => void;
  onRedLight: () => void;
  onEditSite: () => void;
}

export function Header({ site, goal, redLight, onGoal, onRedLight, onEditSite }: Props) {
  return (
    <header className="top">
      <span className="brand">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path className="brand-arc" d="M3 18a9 9 0 0 1 18 0" />
          <path className="brand-star" d="M12 2l1.4 3.6L17 7l-3.6 1.4L12 12l-1.4-3.6L7 7l3.6-1.4z" />
        </svg>
        Nightwatch
      </span>
      {site && (
        <>
          <button type="button" className="quiet place" onClick={onEditSite}>
            <span className="sr">Change place: </span>{site.name}
            <span className="muted"> {SKY_NAMES[site.bortle]}</span>
          </button>
          <fieldset className="segments">
            <legend className="sr">What do you want to see?</legend>
            {GOALS.map((g) => (
              <label key={g.id} title={g.hint}>
                <input type="radio" name="goal" checked={goal === g.id} onChange={() => onGoal(g.id)} />
                <span>{g.label}</span>
              </label>
            ))}
          </fieldset>
        </>
      )}
      <button type="button" className="quiet red-toggle" aria-pressed={redLight} onClick={onRedLight} title="Protects your night vision outside">
        <span className="dot" aria-hidden="true" /> Red light
      </button>
    </header>
  );
}
