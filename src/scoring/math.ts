export const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

/** 0 at `from`, 1 at `to`, straight between, and flat outside. `from` may be the larger. */
export const ramp = (x: number, from: number, to: number) => clamp((x - from) / (to - from), 0, 1);

export const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);

/** How much of a spell's quality counts, given its length: 1 h 0.82, 2 h 0.91, 4 h 0.98. */
export const durationEffect = (hours: number) => 1 - 0.35 * Math.exp(-hours / 1.5);
