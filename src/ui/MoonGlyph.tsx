/** The Moon as it looks tonight. `longitude`: 0 new, 90 first quarter, 180 full. */
export function MoonGlyph({ longitude, south, size = 18 }: { longitude: number; south: boolean; size?: number }) {
  const waxing = longitude < 180;
  const k = Math.cos((longitude * Math.PI) / 180);
  const r = 9;
  // Lit limb on the right while waxing (northern view), then the terminator as a half-ellipse.
  const limb = waxing ? 1 : 0;
  const bulge = (k > 0) === waxing ? 0 : 1;
  const lit = `M0 ${-r}A${r} ${r} 0 0 ${limb} 0 ${r}A${Math.abs(k) * r} ${r} 0 0 ${bulge} 0 ${-r}Z`;
  return (
    <svg className="moon" width={size} height={size} viewBox="-10 -10 20 20" aria-hidden="true">
      <circle r={r} className="moon-dark" />
      <path d={lit} className="moon-lit" transform={south ? 'rotate(180)' : undefined} />
    </svg>
  );
}
