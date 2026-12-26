import { useEffect, useMemo, useRef } from 'react';
import { horizontalBatch, solarSystemAt } from '../astro';
import { sky } from '../data';
import type { Site } from '../shared/types';
import { project } from './projection';
import { useWidth } from './useWidth';

type Point = readonly [number, number];

const STARS: Point[] = sky.stars.map((s) => [s[0], s[1]]);
const PATHS = sky.lines.flatMap((l) => l.paths);
const LINE_POINTS: Point[] = PATHS.flat();
const LABELS = Object.values(sky.labels);
const LABEL_POINTS: Point[] = LABELS.map((l) => l.at);
const MARGIN = 22;

interface Props {
  site: Site;
  time: number;
  facing: number;
  marked: { name: string; alt: number; az: number } | null;
}

export function SkyMap({ site, time, facing, marked }: Props) {
  const [box, width] = useWidth<HTMLDivElement>(460);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = Math.min(width, 520);

  const placed = useMemo(() => ({
    stars: horizontalBatch(site, STARS, time),
    lines: horizontalBatch(site, LINE_POINTS, time),
    labels: horizontalBatch(site, LABEL_POINTS, time),
    bodies: solarSystemAt(site, time),
  }), [site, time]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;

    const draw = () => {
      const ratio = globalThis.devicePixelRatio || 1;
      el.width = size * ratio;
      el.height = size * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const css = getComputedStyle(el);
      const token = (name: string) => css.getPropertyValue(name).trim();
      const ink = { dome: token('--dome'), line: token('--line-strong'), star: token('--ink'), muted: token('--muted'), accent: token('--accent') };
      const radius = size / 2 - MARGIN;
      const at = (h: { alt: number; az: number }) => {
        const p = project(h, facing);
        return { x: size / 2 + p.x * radius, y: size / 2 + p.y * radius };
      };
      const font = (px: number, weight = 400) => { ctx.font = `${weight} ${px}px "Inter Variable", system-ui, sans-serif`; };
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = ink.dome;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.strokeStyle = ink.line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      let index = 0;
      for (const path of PATHS) {
        let previous: { alt: number; az: number } | undefined;
        for (let i = 0; i < path.length; i++) {
          const point = placed.lines[index++];
          if (point && previous && (point.alt > 0 || previous.alt > 0) && Math.min(point.alt, previous.alt) > -30) {
            const a = at(previous);
            const b = at(point);
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
          previous = point;
        }
      }
      ctx.stroke();

      ctx.fillStyle = ink.star;
      placed.stars.forEach((h, i) => {
        const star = sky.stars[i];
        if (!star || h.alt <= 0) return;
        const p = at(h);
        ctx.globalAlpha = Math.min(1, Math.max(0.35, 1.05 - star[2] * 0.14));
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.6, 2.7 - star[2] * 0.48), 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.restore();

      const taken: { x: number; y: number; w: number }[] = [];
      /** Writes the text at the first height that is free, and leaves it out if none is. */
      const label = (text: string, wantedX: number, ...heights: number[]) => {
        const w = ctx.measureText(text).width;
        const x = Math.min(size - w / 2 - 2, Math.max(w / 2 + 2, wantedX));
        const y = heights.find((h) => !taken.some((t) => Math.abs(t.y - h) < 14 && Math.abs(t.x - x) < (t.w + w) / 2 + 6));
        if (y === undefined) return;
        taken.push({ x, y, w });
        ctx.fillText(text, x, y);
      };

      if (marked && marked.alt > 0) {
        const p = at(marked);
        ctx.strokeStyle = ink.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = ink.accent;
        font(13, 600);
        label(marked.name, p.x, p.y - 21, p.y + 23);
      }
      font(12, 600);
      // Brightest first, so that Jupiter keeps its label when it stands beside something fainter.
      const visible = placed.bodies.filter((b) => b.alt > 0 && b.magnitude < 5).sort((a, b) => a.magnitude - b.magnitude);
      for (const b of visible) {
        const p = at(b);
        ctx.fillStyle = ink.accent;
        ctx.beginPath();
        ctx.arc(p.x, p.y, b.kind === 'moon' ? 7 : 4, 0, Math.PI * 2);
        ctx.fill();
        if (b.name !== marked?.name) label(b.name, p.x, p.y + 17, p.y - 17, p.y + 31);
      }
      ctx.fillStyle = ink.muted;
      font(11);
      placed.stars.forEach((h, i) => {
        const star = sky.stars[i];
        if (!star?.[4] || star[2] > 1.3 || h.alt < 6) return;
        const p = at(h);
        label(star[4], p.x, p.y + 12);
      });
      placed.labels.forEach((h, i) => {
        const name = LABELS[i]?.name;
        if (!name || h.alt < 22) return;
        const p = at(h);
        label(name.toUpperCase(), p.x, p.y);
      });

      ctx.strokeStyle = ink.line;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = ink.star;
      font(13, 600);
      for (const [name, az] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]] as const) {
        const a = ((az - facing) * Math.PI) / 180;
        ctx.fillText(name, size / 2 + Math.sin(a) * (radius + 12), size / 2 + Math.cos(a) * (radius + 12));
      }
    };

    draw();
    void document.fonts.ready.then(draw);
    // The red-light mode swaps the colour tokens, so the canvas has to be repainted.
    const observer = new MutationObserver(draw);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-light'] });
    return () => observer.disconnect();
  }, [placed, facing, marked, size]);

  return (
    <div ref={box} className="map">
      <canvas ref={canvas} style={{ width: size, height: size }} role="img" aria-label="Map of the whole sky. The list beside it gives the same directions in words." />
    </div>
  );
}
