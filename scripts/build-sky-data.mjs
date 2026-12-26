// Rebuilds src/data/sky.json from an unpacked copy of d3-celestial (BSD-3-Clause, Olaf Frohn).
// Usage: node scripts/build-sky-data.mjs <path to d3-celestial/data>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const read = (file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
const ra = (lon) => Number((((lon % 360) + 360) % 360).toFixed(2));
const point = ([lon, lat]) => [ra(lon), Number(lat.toFixed(2))];

const names = read('starnames.json');
const stars = read('stars.6.json').features
  .filter((f) => f.properties.mag <= 4.6)
  .sort((a, b) => a.properties.mag - b.properties.mag)
  .map((f) => {
    const name = f.properties.mag <= 2.6 ? names[f.id]?.name : '';
    const row = [...point(f.geometry.coordinates), f.properties.mag, Number(f.properties.bv) || 0];
    return name ? [...row, name] : row;
  });
const labels = Object.fromEntries(
  read('constellations.json').features.map((f) => [f.id, { name: f.properties.name, at: point(f.geometry.coordinates) }]),
);
const lines = read('constellations.lines.json').features.map((f) => ({
  id: f.id,
  paths: f.geometry.coordinates.map((path) => path.map(point)),
}));
const messier = read('messier.json').features.map((f) => ({
  id: f.properties.name, alt: f.properties.alt, type: f.properties.type, mag: f.properties.mag,
  dim: f.properties.dim, at: point(f.geometry.coordinates),
}));
const out = join(import.meta.dirname, '..', 'src', 'data', 'sky.json');
writeFileSync(out, JSON.stringify({ stars, labels, lines, messier }));
console.log({ stars: stars.length, constellations: lines.length, messier: messier.length });
