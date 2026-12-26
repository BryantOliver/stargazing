import type { Bortle } from '../shared/types';

/** Plain names for the nine Bortle classes. */
export const SKY_NAMES: Record<Bortle, string> = {
  1: 'Wilderness sky', 2: 'Truly dark sky', 3: 'Rural sky', 4: 'Village-edge sky', 5: 'Outer-suburb sky',
  6: 'Suburban sky', 7: 'Town sky', 8: 'City sky', 9: 'City-centre sky',
};

export const SKIES: { bortle: Bortle; label: string }[] = [
  { bortle: 1, label: '1: Remote wilderness, no glow anywhere' },
  { bortle: 2, label: '2: Truly dark, Milky Way full of detail' },
  { bortle: 3, label: '3: Rural, faint glow on the horizon' },
  { bortle: 4, label: '4: Village edge, Milky Way still clear' },
  { bortle: 5, label: '5: Outer suburb, Milky Way faint' },
  { bortle: 6, label: '6: Suburb, Milky Way only overhead if at all' },
  { bortle: 7, label: '7: Town, sky looks grey' },
  { bortle: 8, label: '8: City, only bright stars' },
  { bortle: 9, label: '9: City centre, a handful of stars' },
];
