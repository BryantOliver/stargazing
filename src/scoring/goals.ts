import type { Goal } from '../shared/types';

interface GoalProfile {
  /** The Sun must be at or below this altitude for an hour to be usable. */
  sunLimit: number;
  /** Magnitudes of extra sky brightness that cut darkness to 1/e, and how sharply it falls. */
  glow: { scale: number; power: number };
  /** Share of darkness judged against a pristine sky, rather than against the site's own best. */
  absoluteShare: number;
  /** The most each factor can take off the score. */
  weights: { transparency: number; seeing: number; comfort: number };
}

export const GOALS: Record<Goal, GoalProfile> = {
  general: {
    sunLimit: -12, glow: { scale: 4.5, power: 1 }, absoluteShare: 0.15,
    weights: { transparency: 0.25, seeing: 0.12, comfort: 0.13 },
  },
  'deep-sky': {
    sunLimit: -12, glow: { scale: 2, power: 1 }, absoluteShare: 0.25,
    weights: { transparency: 0.4, seeing: 0.05, comfort: 0.1 },
  },
  // Planets outshine moonlight and late twilight, but need steady air.
  planets: {
    sunLimit: -6, glow: { scale: 11, power: 2 }, absoluteShare: 0,
    weights: { transparency: 0.1, seeing: 0.45, comfort: 0.1 },
  },
};
