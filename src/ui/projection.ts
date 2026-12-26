import type { Horizontal } from '../shared/types';

const RAD = Math.PI / 180;

/**
 * Stereographic sky dome on a unit disc, zenith at the centre. The direction the observer
 * faces is at the bottom, so east falls on the left when facing south, as in the real sky.
 */
export function project({ alt, az }: Horizontal, facing: number): { x: number; y: number } {
  const r = Math.tan(((90 - alt) / 2) * RAD);
  const a = (az - facing) * RAD;
  return { x: r * Math.sin(a), y: r * Math.cos(a) };
}
