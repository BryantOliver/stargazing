import raw from './sky.json';

/** [right ascension, declination, magnitude, B-V colour, name?], J2000 degrees, brightest first. */
export type StarRow = [number, number, number, number, string?];

export interface Messier {
  id: string;
  alt: string;
  type: string;
  mag: number;
  /** Apparent size in arcminutes, e.g. "6x4" */
  dim: string;
  at: [number, number];
}

interface SkyData {
  stars: StarRow[];
  labels: Record<string, { name: string; at: [number, number] }>;
  lines: { id: string; paths: [number, number][][] }[];
  messier: Messier[];
}

export const sky = raw as unknown as SkyData;
