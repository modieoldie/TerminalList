/**
 * Makes site/world.json, the country shapes for the map, from Natural Earth's 1:50m countries (public domain). Run it
 * only to update the shapes: `node site/make-world.ts`. Shapes are projected with the Equal Earth projection, which
 * keeps every country's area true, so large countries don't look more important than they are.
 */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { COUNTRIES } from '../data/lib/countries.ts';

const SOURCE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';
const WIDTH = 1000;
/** Points closer than this, in map units, are merged. A thousandth of the width keeps coastlines recognisable. */
const DETAIL = 0.7;
/** Countries smaller than this on the map also get a dot, so they can be seen and clicked. Territories don't. */
const TINY = 12;

/** Natural Earth leaves these without an ISO code. Somaliland is shown with Somalia, whose prices include its markets. */
const CODES: Record<string, string> = { KOS: 'XKX', SOL: 'SOM' };

type Ring = [number, number][];
interface Feature { properties: Record<string, string>; geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: Ring[] | Ring[][] } }

// Equal Earth (Šavrič, Patterson and Jenny, 2018).
const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796];
const M = Math.sqrt(3) / 2;
function equalEarth(lon: number, lat: number): [number, number] {
  const l = (lon * Math.PI) / 180, t = Math.asin(M * Math.sin((lat * Math.PI) / 180));
  const t2 = t * t, t6 = t2 * t2 * t2;
  return [(l * Math.cos(t)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))];
}
const HALF_WIDTH = equalEarth(180, 0)[0];
const scale = WIDTH / 2 / HALF_WIDTH;
const project = ([lon, lat]: [number, number]): [number, number] => {
  const [x, y] = equalEarth(lon, lat);
  return [Math.round((x * scale + WIDTH / 2) * 10) / 10, Math.round(-y * scale * 10) / 10];
};

function simplify(ring: Ring): Ring {
  const points = ring.map(project);
  const kept: Ring = [points[0]];
  for (const p of points.slice(1, -1)) {
    const last = kept.at(-1)!;
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= DETAIL) kept.push(p);
  }
  return kept;
}

const area = (r: Ring) => Math.abs(r.reduce((sum, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return sum + x * y2 - x2 * y; }, 0)) / 2;

const { features } = (await (await fetch(SOURCE)).json()) as { features: Feature[] };
const shapes = [];
let top = Infinity, bottom = -Infinity;
for (const { properties: p, geometry } of features) {
  if (p.ADM0_A3 === 'ATA') continue; // Antarctica has no shops to price.
  const iso3 = /^[A-Z]{3}$/.test(p.ISO_A3_EH) ? p.ISO_A3_EH : CODES[p.ADM0_A3] ?? p.ADM0_A3;
  const polygons = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) as Ring[][];
  const outer = polygons.map((rings) => rings.map(simplify));
  const largest = outer.flat().reduce((a, b) => (area(b) > area(a) ? b : a));
  const rings = outer.flat().filter((r) => r.length >= 3 && (area(r) > 0.3 || r === largest));
  const d = rings.map((r) => `M${r.map(([x, y]) => `${x} ${y}`).join('L')}Z`).join('');
  const xs = rings.flat().map(([x]) => x), ys = rings.flat().map(([, y]) => y);
  top = Math.min(top, ...ys); bottom = Math.max(bottom, ...ys);
  const total = rings.reduce((s, r) => s + area(r), 0);
  const dot = total < TINY && COUNTRIES.includes(iso3) && p.TYPE !== 'Dependency' ? [Math.round(((Math.min(...xs) + Math.max(...xs)) / 2) * 10) / 10, Math.round(((Math.min(...ys) + Math.max(...ys)) / 2) * 10) / 10] : undefined;
  shapes.push({ iso3, name: p.NAME, d, ...(dot && { dot }) });
}
const box = [0, Math.floor(top), WIDTH, Math.ceil(bottom - top)];
const file = join(import.meta.dirname, 'world.json');
await writeFile(file, JSON.stringify({ source: 'Made with Natural Earth (public domain), Equal Earth projection', viewBox: box.join(' '), shapes }));
console.log(`${shapes.length} shapes, view box ${box.join(' ')}, ${shapes.filter((s) => s.dot).length} with dots`);
