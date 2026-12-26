import type { Bortle, Site } from '../shared/types';

const site = (name: string, lat: number, lon: number, timeZone: string, bortle: Bortle = 4): Site =>
  ({ name, lat, lon, elevationM: 20, timeZone, bortle });

export const london = site('London', 51.48, 0, 'Europe/London', 8);
export const exmoor = site('Exmoor', 51.1, -3.7, 'Europe/London', 2);
export const burgos = site('Burgos', 42.34, -3.7, 'Europe/Madrid');
export const tromso = site('Tromso', 69.65, 18.96, 'Europe/Oslo');
export const longyearbyen = site('Longyearbyen', 78.22, 15.65, 'Arctic/Longyearbyen');
export const northPole = site('North Pole', 90, 0, 'UTC', 1);
export const sydney = site('Sydney', -33.87, 151.21, 'Australia/Sydney');
export const adelaide = site('Adelaide', -34.93, 138.6, 'Australia/Adelaide');
export const auckland = site('Auckland', -36.85, 174.76, 'Pacific/Auckland');

export const utc = (text: string) => Date.parse(`${text}Z`);
