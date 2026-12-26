import { Body, Illumination } from 'astronomy-engine';
import type { Equipment, Goal, Horizontal, NightAstro, Site, Target, TargetKind } from '../shared/types';
import { FIXED_TARGETS } from './catalogue';
import { astroTime, clamp, maxBy, MINUTE, moments, moonState, observerAt, sinDeg, sunAltitude, type MoonState } from './core';
import { horizontalBatch, solarSystemAt, type SolarSystemBody } from './position';
import { limitingMagnitude, skyBrightness } from './skyglow';

const STEP = 15 * MINUTE;
const MIN_ALT = 15;
const MAX_TARGETS = 18;
/** Keeps the list varied: patterns and doubles are nearly always up and would otherwise crowd it. */
const MAX_OF_KIND: Partial<Record<TargetKind, number>> = { constellation: 3, 'double-star': 4 };
const DARK_SKY = 21.9;
const EXTINCTION = 0.2;

/** Highest Sun at which each kind is worth trying. */
const SUN_LIMIT: Record<TargetKind, number> = {
  moon: 0, planet: -6, star: -8, 'double-star': -8, constellation: -10, cluster: -12, galaxy: -15, nebula: -15, 'milky-way': -18,
};
/** How much sky glow spoils each kind, unless the object says otherwise. */
const GLARE: Record<TargetKind, number> = {
  moon: 0, planet: 0.05, star: 0.1, 'double-star': 0.1, constellation: 0.35, cluster: 0.45, nebula: 1, galaxy: 1.2, 'milky-way': 1.5,
};

type Group = 'faint' | 'planet' | 'moon' | 'other';
const GROUP: Record<TargetKind, Group> = {
  galaxy: 'faint', nebula: 'faint', cluster: 'faint', 'milky-way': 'faint',
  planet: 'planet', moon: 'moon', star: 'other', 'double-star': 'other', constellation: 'other',
};
const GOAL_WEIGHT: Record<Goal, Record<Group, number>> = {
  general: { faint: 1, planet: 1, moon: 0.9, other: 0.85 },
  'deep-sky': { faint: 1, planet: 0.6, moon: 0.3, other: 0.7 },
  planets: { faint: 0.5, planet: 1, moon: 0.95, other: 0.75 },
};

interface Moment {
  time: number;
  sunAlt: number;
  moon: MoonState;
}

/** 0-100 for one object at one moment, or null when it cannot sensibly be seen then. */
function reward(
  site: Site, goal: Goal, now: Moment, where: Horizontal, kind: TargetKind, value: number,
  sunLimit = SUN_LIMIT[kind], glare = GLARE[kind],
): number | null {
  if (where.alt < MIN_ALT || now.sunAlt > sunLimit) return null;
  const height = 0.5 + 0.5 * clamp((where.alt - MIN_ALT) / 30, 0, 1);
  const glow = (DARK_SKY - skyBrightness(site.bortle, now.sunAlt, now.moon, where)) / 4.5;
  return value * height * clamp(1 - glare * glow, 0.05, 1) * GOAL_WEIGHT[goal][GROUP[kind]];
}

/** Naked-eye limit towards the object, allowing for the thicker air lower down. */
function limitTowards(site: Site, now: Moment, where: Horizontal): number {
  const brightness = skyBrightness(site.bortle, now.sunAlt, now.moon, where);
  return limitingMagnitude(brightness) - EXTINCTION * (1 / sinDeg(where.alt) - 1);
}

function fixedTargets(site: Site, goal: Goal, timeline: Moment[]): Target[] {
  const points = FIXED_TARGETS.map((target) => target.at);
  const tracks = timeline.map((now) => ({ now, positions: horizontalBatch(site, points, now.time) }));

  return FIXED_TARGETS.flatMap((target, i) => {
    const sightings = tracks.flatMap(({ now, positions }) => {
      const where = positions[i];
      const rank = where && reward(site, goal, now, where, target.kind, target.value, undefined, target.glare);
      return where && typeof rank === 'number' ? [{ now, where, rank }] : [];
    });
    const best = maxBy(sightings, (s) => s.rank);
    if (!best) return [];
    const limit = limitTowards(site, best.now, best.where);
    const look = target.looks.find(([, needsLimit]) => limit >= needsLimit);
    if (!look) return [];
    const [equipment, , blurb] = look;
    const [raDeg, decDeg] = target.at;
    return [{
      id: target.id, name: target.name, kind: target.kind, raDeg, decDeg, magnitude: target.magnitude,
      equipment, blurb, bestTime: best.now.time, best: best.where, rank: Math.round(best.rank),
    }];
  });
}

interface PlanetInfo {
  equipment: Equipment;
  value: number;
  sunLimit: number;
  blurb: string;
}

function describeMoon(moon: MoonState): PlanetInfo | null {
  if (moon.illumination < 0.01) return null;
  const base = { equipment: 'binoculars', sunLimit: SUN_LIMIT.moon } as const;
  if (moon.illumination > 0.93) {
    return { ...base, value: 55, blurb: 'Bright and almost shadowless: the dark lava plains stand out, but craters look flat.' };
  }
  // A thin crescent is a sight in itself, though there is little of it to explore.
  const value = moon.illumination < 0.12 ? 68 : 84;
  return { ...base, value, blurb: 'Craters and mountains stand out along the line between light and dark.' };
}

function describePlanet(body: SolarSystemBody, time: number): PlanetInfo | null {
  const light = () => Illumination(body.name as Body, astroTime(time));
  switch (body.name) {
    case Body.Mercury:
      return body.magnitude > 2 ? null : { equipment: 'eye', value: 60, sunLimit: -6, blurb: 'A steady point of light low in the twilight, visible only for a short time.' };
    case Body.Venus: {
      const lit = Math.round(light().phase_fraction * 100);
      return { equipment: 'eye', value: 88, sunLimit: -4, blurb: `The brightest point in the sky; a small telescope shows it about ${lit}% lit, like a tiny Moon.` };
    }
    case Body.Mars:
      return body.magnitude < -0.5
        ? { equipment: 'eye', value: 90, sunLimit: -6, blurb: 'A bright, steady orange light; a telescope shows a small disc, perhaps with a dusky marking.' }
        : { equipment: 'eye', value: clamp(70 - body.magnitude * 15, 40, 75), sunLimit: -6, blurb: 'A steady orange point; a telescope shows only a tiny disc at present.' };
    case Body.Jupiter:
      return { equipment: 'binoculars', value: 96, sunLimit: -5, blurb: 'Up to four moons show as tiny dots in a line; a telescope adds two dark cloud belts.' };
    case Body.Saturn: {
      const narrow = Math.abs(light().ring_tilt ?? 90) < 8;
      return { equipment: 'telescope', value: narrow ? 84 : 93, sunLimit: -6, blurb: narrow
        ? 'A small golden disc with its rings nearly edge-on, like a thin line through it.'
        : 'A small golden disc with its rings clearly visible from about 30 times magnification.' };
    }
    case Body.Uranus:
      return { equipment: 'binoculars', value: 34, sunLimit: -12, blurb: 'A faint star-like point; you need a chart to tell it from the stars around it.' };
    case Body.Neptune:
      return { equipment: 'telescope', value: 22, sunLimit: -12, blurb: 'A very faint star-like point that takes a chart and patience to identify.' };
    default:
      return null;
  }
}

function solarSystemTargets(site: Site, goal: Goal, timeline: Moment[]): Target[] {
  const tracks = timeline.map((now) => ({ now, bodies: solarSystemAt(site, now.time) }));
  const [first] = tracks;
  if (!first) return [];
  return first.bodies.flatMap((body, i) => {
    const info = body.kind === 'moon' ? describeMoon(first.now.moon) : describePlanet(body, first.now.time);
    if (!info) return [];
    const sightings = tracks.flatMap(({ now, bodies }) => {
      const where = bodies[i];
      const rank = where && reward(site, goal, now, where, body.kind, info.value, info.sunLimit);
      return where && typeof rank === 'number' ? [{ now, where, rank }] : [];
    });
    const best = maxBy(sightings, (s) => s.rank);
    if (!best) return [];
    const { raDeg, decDeg, magnitude, alt, az } = best.where;
    return [{
      id: body.id, name: body.name, kind: body.kind, raDeg, decDeg, magnitude: Math.round(magnitude * 10) / 10,
      equipment: info.equipment, blurb: info.blurb, bestTime: best.now.time, best: { alt, az }, rank: Math.round(best.rank),
    }];
  });
}

export function findTargets(
  site: Site, night: NightAstro, window: { start: number; end: number }, goal: Goal,
): Target[] {
  const observer = observerAt(site);
  const timeline = moments(Math.max(window.start, night.start), Math.min(window.end, night.end), STEP)
    .map((time) => ({ time, sunAlt: sunAltitude(observer, time), moon: moonState(observer, time) }));

  const ranked = [...solarSystemTargets(site, goal, timeline), ...fixedTargets(site, goal, timeline)]
    .sort((a, b) => b.rank - a.rank);
  const taken = new Map<TargetKind, number>();
  return ranked.filter(({ kind }) => {
    const count = (taken.get(kind) ?? 0) + 1;
    taken.set(kind, count);
    return count <= (MAX_OF_KIND[kind] ?? MAX_TARGETS);
  }).slice(0, MAX_TARGETS);
}
