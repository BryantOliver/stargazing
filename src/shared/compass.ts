const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const;
const SHORT = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'] as const;

const wrap = (az: number) => ((az % 360) + 360) % 360;

export const compassName = (az: number): string => POINTS[Math.round(wrap(az) / 45) % 8] ?? 'north';
export const compassShort = (az: number): string => SHORT[Math.round(wrap(az) / 22.5) % 16] ?? 'N';

/** Height in words a beginner can act on. A fist at arm's length covers about 10 degrees. */
export function heightPhrase(alt: number): string {
  if (alt >= 75) return 'almost overhead';
  if (alt >= 50) return 'high up';
  const fists = Math.max(1, Math.round(alt / 10));
  return `${fists} ${fists === 1 ? 'fist' : 'fists'} above the horizon`;
}
