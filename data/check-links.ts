/**
 * Checks every link the site shows: each source's dataset page and licence, and the link of every figure. Run it after
 * `npm run check-data`: `npm run check-links`. Exits with 1 if any link is broken.
 *
 * Some publishers turn away programs. At the site owner's request, a link they refuse is opened again in a real browser
 * that presents itself as a person's (lib/browser.ts); files are taken from the copy the readers already downloaded
 * that way, so they are not fetched twice.
 * - Statistics Canada refuses even the browser, so each table is checked through its Web Data Service, the interface
 *   it publishes for programs.
 * - The Humanitarian Data Exchange asks visitors to wait 10 seconds between pages, so a few pages are opened in the
 *   browser that far apart, and every dataset is checked against HDX's own records, which the WFP reader downloads.
 * - FAO's server stalls under many requests. Every series link is checked against FAO's own list of series, and a few
 *   are fetched.
 * Kenya's statistics bureau forgets part of its certificate chain; the missing pieces are supplied, as the Kenyan
 * reader does, and the connection is still fully checked.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { supplyMissingCertificates } from './lib/certificates.ts';
import { browserFetch, browserPage, closeBrowser } from './lib/browser.ts';
import { fetchJson } from './lib/http.ts';
import type { SiteData } from './lib/site.ts';
import { countryPages, DATASET } from './sources/wfp.ts';

const USER_AGENT = 'world-goods-prices link check';
const TIMEOUT_MS = 30_000;
/** Pause between two links on the same site, so no site gets more than one request at a time from us. */
const PAUSE_MS = 500;
const FAO_SAMPLE = 5;
/** HDX pages opened in the browser, and the wait between them that HDX asks for. */
const HDX_PAGES = 3;
const HDX_WAIT_MS = 10_000;
const FAO_API = 'https://fpma.fao.org/giews/v4/global/price_module/api/v1';

type Outcome = { ok: true; how: string } | { ok: false; why: string; refused?: boolean };

const site = JSON.parse(await readFile(join(import.meta.dirname, 'out', 'site.json'), 'utf8')) as SiteData;
const links = new Set<string>(['https://frankfurter.dev/', 'https://www.naturalearthdata.com/']);
for (const info of Object.values(site.sources)) { links.add(info!.home); links.add(info!.licenceUrl); }
for (const price of Object.values(site.prices).flat()) for (const s of price!.sources) for (const f of s.figures) links.add(f.url);

supplyMissingCertificates();

/** What a firewall's challenge page carries in place of the page itself (Incapsula, Cloudflare). */
const CHALLENGE = /_Incapsula_Resource|challenge-platform|cf-challenge|distil_referrer/i;

/** The first part of an HTML answer, enough to tell a challenge page from the page; other answers are not read. */
async function opening(response: Response): Promise<string> {
  if (!response.body || !/html/i.test(response.headers.get('content-type') ?? '')) { await response.body?.cancel(); return ''; }
  const reader = response.body.getReader();
  const { value } = await reader.read();
  await reader.cancel();
  return new TextDecoder().decode(value);
}

async function visit(url: string): Promise<Outcome> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      // Some firewalls answer 202, or even 200, with a challenge page instead of the page itself.
      const challenged = CHALLENGE.test(await opening(response));
      if (response.ok && response.status !== 202 && !challenged) return { ok: true, how: `answered ${response.status}` };
      if (challenged || [202, 401, 403, 406, 429].includes(response.status)) {
        return { ok: false, why: `refused an automated visit (${response.status}${challenged ? ', a firewall challenge page' : ''})`, refused: true };
      }
      if (response.status < 500 || attempt === 2) return { ok: false, why: `answered ${response.status}` };
    } catch (error) {
      const reason = (error as Error & { cause?: { code?: string } }).cause?.code ?? (error as Error).message;
      if (attempt === 2) return { ok: false, why: reason };
    }
    await sleep(5_000);
  }
}

/** Statistics Canada table pages, checked through its Web Data Service. */
async function statcanTable(url: string): Promise<Outcome> {
  const pid = new URL(url).searchParams.get('pid');
  if (!pid) return visit(url);
  const response = await fetch('https://www150.statcan.gc.ca/t1/wds/rest/getCubeMetadata', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
    body: JSON.stringify([{ productId: Number(pid.slice(0, 8)) }]), signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const [answer] = (await response.json()) as { status: string; object?: { cubeTitleEn?: string } }[];
  return answer?.status === 'SUCCESS'
    ? { ok: true, how: `table "${answer.object?.cubeTitleEn}" exists (checked through Statistics Canada's Web Data Service)` }
    : { ok: false, why: `Statistics Canada does not know table ${pid}` };
}

/** Opens a link a site refused to a program, as a person's browser would: pages are loaded, files downloaded. */
async function throughBrowser(url: string): Promise<Outcome> {
  try {
    if (/\.(zip|csv|xlsx?|pdf)$/i.test(new URL(url).pathname)) {
      const bytes = await browserFetch(url, new URL('/', url).href, 168);
      return { ok: true, how: `downloaded in a browser (${bytes.length} bytes)` };
    }
    const { status } = await browserPage(url);
    return status >= 200 && status < 400 ? { ok: true, how: `opened in a browser (${status})` } : { ok: false, why: `answered a browser ${status}` };
  } catch (error) {
    return { ok: false, why: `refused a browser too: ${(error as Error).message}`, refused: true };
  }
}

const results = new Map<string, Outcome>();
const byHost = Map.groupBy([...links], (url) => new URL(url).hostname);

/** HDX: every dataset link against HDX's own records, and a few of its pages opened in the browser, as far apart as it asks. */
async function checkHdx(urls: string[]): Promise<void> {
  const datasets = new Set((await countryPages()).values());
  const world = await fetchJson<{ result: { name: string } }>(DATASET).then((d) => `https://data.humdata.org/dataset/${d.result.name}`, () => null);
  if (world) datasets.add(world);
  for (const url of urls) {
    results.set(url, datasets.has(url) ? { ok: true, how: 'in HDX\'s own dataset records' } : { ok: false, why: 'not in HDX\'s dataset records' });
  }
  for (const [i, url] of urls.slice(0, HDX_PAGES).entries()) {
    if (i) await sleep(HDX_WAIT_MS);
    const opened = await throughBrowser(url);
    if (!opened.ok) results.set(url, opened);
    else if (datasets.has(url)) results.set(url, { ok: true, how: `${opened.how}; in HDX's own dataset records` });
  }
}

/** FAO: every series link against FAO's list of series and a few fetched, then FAO's other pages. Returns how many were fetched. */
async function checkFao(urls: string[]): Promise<number> {
  const series = urls.filter((url) => url.includes('uuid__in='));
  const { results: list } = await fetchJson<{ results: { uuid: string }[] }>(`${FAO_API}/FpmaSerieDomestic/`, { timeoutMs: 120_000 });
  const known = new Set(list.map((s) => s.uuid));
  const sample = new Set(series.filter((_, i) => i % Math.max(1, Math.floor(series.length / FAO_SAMPLE)) === 0).slice(0, FAO_SAMPLE));
  for (const url of series) {
    const uuid = new URL(url).searchParams.get('uuid__in')!;
    if (!known.has(uuid)) results.set(url, { ok: false, why: 'not in FAO\'s list of series' });
    else if (!sample.has(url)) results.set(url, { ok: true, how: 'in FAO\'s list of series' });
  }
  for (const url of sample) {
    const outcome = await visit(url);
    results.set(url, outcome.ok ? { ok: true, how: `fetched: ${outcome.how}` } : outcome);
    await sleep(PAUSE_MS);
  }
  await checkSite('fpma.fao.org', urls.filter((url) => !series.includes(url)));
  return sample.size;
}

/** Any other site: one link at a time, with a pause between. A link refused to a program is opened in the browser. */
async function checkSite(host: string, urls: string[]): Promise<void> {
  for (const url of urls) {
    if (host === 'www150.statcan.gc.ca') results.set(url, await statcanTable(url).catch((e: Error) => ({ ok: false as const, why: e.message })));
    else {
      const outcome = await visit(url);
      results.set(url, !outcome.ok && outcome.refused ? await throughBrowser(url) : outcome);
    }
    await sleep(PAUSE_MS);
  }
}

// Sites side by side, one link at a time on each.
const hdx = byHost.get('data.humdata.org') ?? [];
const fao = byHost.get('fpma.fao.org') ?? [];
byHost.delete('data.humdata.org');
byHost.delete('fpma.fao.org');
const [, faoFetched] = await Promise.all([checkHdx(hdx), checkFao(fao), ...[...byHost].map(([host, urls]) => checkSite(host, urls))]);
const faoSeries = fao.filter((url) => url.includes('uuid__in=')).length;

const broken = [...results].filter(([, o]) => !o.ok && !o.refused);
const refused = [...results].filter(([, o]) => !o.ok && o.refused);
const hosts = Map.groupBy([...results], ([url]) => new URL(url).hostname);
console.log(`${results.size} links on ${hosts.size} sites: ${results.size - broken.length - refused.length} work, ${refused.length} refused an automated visit, ${broken.length} broken`);
const inBrowser = Map.groupBy([...results].filter(([, o]) => o.ok && / in a browser /.test(` ${o.how} `)), ([url]) => new URL(url).hostname);
console.log(`Opened in a browser after refusing a program: ${[...inBrowser].map(([host, list]) => `${host} ${list.length}`).join(', ') || 'none'}.`);
console.log(`HDX: ${hdx.length} checked against its dataset records.`);
console.log(`FAO: ${faoFetched} series fetched, ${faoSeries - faoFetched} checked against its list.`);
for (const [url, o] of refused) console.log(`  refused: ${url} ${!o.ok ? o.why : ''}`);
for (const [url, o] of broken) console.log(`  BROKEN: ${url} ${!o.ok ? o.why : ''}`);
closeBrowser();
process.exitCode = broken.length ? 1 : 0;
