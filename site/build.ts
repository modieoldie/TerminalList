/**
 * Builds the site into dist/: one index.html holding the styles, the script, the map and the prices, so it opens from
 * disk or any static host with nothing else to fetch. Also copies site.json, which the page offers as a download.
 * Run `npm run check-data` first; this reads data/out/site.json.
 */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';

const here = import.meta.dirname;
const root = join(here, '..');
const dist = join(root, 'dist');
const siteJson = join(root, 'data', 'out', 'site.json');

const read = (path: string) => readFile(path, 'utf8');
/** JSON inside a script element: nothing in it may close the element or open a comment. */
const embed = (json: string) => json.replace(/</g, '\\u003c');

const [page, styles, app, world, data] = await Promise.all([
  read(join(here, 'index.html')), read(join(here, 'styles.css')), read(join(here, 'app.ts')), read(join(here, 'world.json')),
  read(siteJson).catch(() => { throw new Error('data/out/site.json is missing: run npm run check-data first'); }),
]);
JSON.parse(data);
const script = stripTypeScriptTypes(app, { mode: 'strip' });
if (script.includes('</script')) throw new Error('The script contains </script, which would end it early');

const parts: [string, string][] = [
  ['/* STYLES */', styles],
  ['<!-- DATA -->', `<script type="application/json" id="site-data">${embed(data)}</script>\n  <script type="application/json" id="world-data">${embed(world)}</script>`],
  ['/* SCRIPT */', script],
];
let html = page;
for (const [marker, content] of parts) {
  if (html.split(marker).length !== 2) throw new Error(`index.html must contain ${marker} exactly once`);
  html = html.replace(marker, () => content);
}
await mkdir(dist, { recursive: true });
await writeFile(join(dist, 'index.html'), html);
await copyFile(siteJson, join(dist, 'site.json'));
console.log(`dist/index.html: ${(html.length / 1024).toFixed(0)} KB`);
