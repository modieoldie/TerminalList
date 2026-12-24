import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GOODS, type Good } from './goods.ts';
import { judge, median, nationalPrice, OFFICIAL, ratio, sharesData, type SourcePrice, type Verdict } from './lib/analyse.ts';
import { COUNTRIES, countryName as name } from './lib/countries.ts';
import { heldBack as reasonHeld, usable, type CountryPrice } from './lib/decide.ts';
import { siteData } from './lib/site.ts';
import { perUsd } from './lib/fx.ts';
import type { Observation, SourceId } from './lib/types.ts';
import { loadBrazilFuel } from './sources/brazil.ts';
import { loadCzechia } from './sources/czechia.ts';
import { loadFao } from './sources/fao.ts';
import { loadBls, loadCrude, loadEuOil, loadEurostat, loadOns, loadStatcan } from './sources/official.ts';
import { loadFrance } from './sources/france.ts';
import { loadIreland } from './sources/ireland.ts';
import { loadJapan } from './sources/japan.ts';
import { loadKenyaFuel, loadKnbs } from './sources/kenya.ts';
import { loadLatvia } from './sources/latvia.ts';
import { loadMalaysiaFuel, loadPricecatcher } from './sources/malaysia.ts';
import { loadMongolia } from './sources/mongolia.ts';
import { closeBrowser } from './lib/browser.ts';
import { loadNewZealandFuel } from './sources/newzealand.ts';
import { loadSingapore } from './sources/singapore.ts';
import { loadSouthAfrica } from './sources/southafrica.ts';
import { loadSwitzerland } from './sources/switzerland.ts';
import { loadSpain } from './sources/spain.ts';
import { loadUkEnergy } from './sources/uk-energy.ts';
import { loadWfp } from './sources/wfp.ts';
import { HELD } from './reviews.ts';

// Keys for sources that need a free account. The daily job supplies them as environment variables instead.
const keys = join(import.meta.dirname, '..', '.env');
if (existsSync(keys)) process.loadEnvFile(keys);

const today = new Date().toISOString().slice(0, 10);
const since = new Date(Date.now() - 200 * 86_400_000).toISOString().slice(0, 10);

/** The country's own statistics come first, then FAO (often official too), then WFP market surveys. */
const PRIORITY: SourceId[] = [
  'bls', 'statcan', 'ons', 'eurostat', 'eu-oil', 'pricecatcher', 'mys-fuel', 'csb-lv', 'insee', 'ofgem', 'epra', 'knbs', 'estat-jp', 'cne-mx',
  'cso-ie', 'czso', 'mapa-es', 'anp-br', 'nso-mn', 'singstat', 'fso-ch', 'mbie-nz', 'statssa', 'fao', 'wfp',
];
/*
 * OFFICIAL sources are always shown when current: the hold-back rules below exist to catch conversion and currency
 * errors in FAO's and WFP's copies. Prices relayed by FAO are not official here, even when a statistics office collected
 * them, because FAO's copy can carry its own errors (Belarus's currency, Sierra Leone's dollar prices).
 */
/** A price this many times above or below the world's middle price needs a person to look at it. */
const UNUSUAL = 4;
/**
 * When a country's goods typically cost this many times the world's middle price, the prices are probably fine
 * and the official exchange rate is not, so everything from that country is held back.
 */
const BAD_RATE = 3;

const loaders: Record<string, () => Promise<Observation[]>> = {
  wfp: () => loadWfp(since), 'eu-oil': loadEuOil, eurostat: loadEurostat, bls: loadBls,
  statcan: () => loadStatcan(since), ons: () => loadOns(since), fao: () => loadFao(since),
  pricecatcher: () => loadPricecatcher(today), 'mys-fuel': loadMalaysiaFuel, 'csb-lv': loadLatvia, insee: loadFrance,
  ofgem: () => loadUkEnergy(today), knbs: loadKnbs, epra: () => loadKenyaFuel(today),
  'estat-jp': () => loadJapan(today),
  'cso-ie': () => loadIreland(since), czso: () => loadCzechia(since), 'mapa-es': loadSpain, 'anp-br': loadBrazilFuel, 'nso-mn': loadMongolia,
  singstat: () => loadSingapore(since), 'fso-ch': () => loadSwitzerland(since),
  'mbie-nz': () => loadNewZealandFuel(since), statssa: () => loadSouthAfrica(since),
  // Mexico (sources/mexico.ts) works but is switched off until its licence is settled.
};
const skip = new Set((process.argv.find((a) => a.startsWith('--skip='))?.slice(7) ?? '').split(','));
const problems: string[] = [];
const read = Object.entries(loaders).filter(([id]) => !skip.has(id));
const observations = (await Promise.all(read.map(async ([id, load]) => {
  try {
    const found = await load();
    console.log(`${id}: ${found.length} prices`);
    return found;
  } catch (error) {
    problems.push(`${id}: ${(error as Error).message}`);
    return [];
  }
}))).flat();

const crude = await loadCrude().catch((error: Error) => { problems.push(`crude: ${error.message}`); return []; });

// ---------------------------------------------------------------- analysis

const groups = Map.groupBy(observations, (o) => `${o.good}|${o.iso3}|${o.source}`);
const prices = new Map<string, SourcePrice[]>();
const withoutRate = new Set<string>();
for (const [key, group] of groups) {
  const price = nationalPrice(group);
  if (!price) continue;
  const rate = await perUsd(price.currency, price.date > today ? today : price.date);
  if (!rate) { withoutRate.add(price.currency); continue; }
  const [good, iso3] = key.split('|');
  const list = prices.get(`${good}|${iso3}`) ?? [];
  list.push({ ...price, usd: price.price / rate });
  prices.set(`${good}|${iso3}`, list);
}

/** Every country's price for every good. */
const goods = new Map<Good, CountryPrice[]>();
const levels = new Map<string, number[]>();
for (const good of GOODS) {
  const found: CountryPrice[] = [];
  for (const [key, sources] of prices) {
    const [id, iso3] = key.split('|');
    if (id !== good.id) continue;
    sources.sort((a, b) => PRIORITY.indexOf(a.source) - PRIORITY.indexOf(b.source));
    const raw = sources.map((s) => groups.get(`${key}|${s.source}`)!);
    const sameData = raw.some((a, i) => raw.slice(i + 1).some((b) => sharesData(a, b)));
    const judged = judge(good, sources, today, sameData);
    const held = HELD.find((h) => h.good === good.id && h.iso3 === iso3 && h.source === judged.headline.source);
    found.push({ iso3, ...judged, ...(held && { verdict: 'held' as const, note: held.reason }), unusual: false, sources });
  }
  const current = found.filter((c) => c.verdict !== 'stale');
  if (current.length) {
    const middle = median(current.map((c) => c.headline.usd));
    for (const c of current) {
      c.unusual = !OFFICIAL.has(c.headline.source) && ratio(c.headline.usd, middle) > UNUSUAL;
      levels.set(c.iso3, [...(levels.get(c.iso3) ?? []), c.headline.usd / middle]);
    }
  }
  goods.set(good, found.sort((a, b) => b.headline.usd - a.headline.usd));
}
/** Countries whose official exchange rate looks unreliable, and how far their prices sit above the middle. */
const badRate = new Map([...levels].filter(([, l]) => l.length >= 3).map(([iso3, l]) => [iso3, median(l)] as const).filter(([, l]) => l > BAD_RATE));
for (const [, countries] of goods) for (const c of countries) if (badRate.has(c.iso3) && !OFFICIAL.has(c.headline.source)) c.unusual = true;

// ------------------------------------------------------------------ report

const LARGE = 'CHN IND USA IDN PAK NGA BRA BGD RUS MEX JPN ETH PHL EGY COD VNM IRN TUR DEU THA GBR FRA ITA ZAF TZA KOR COL KEN ESP ARG DZA SDN UKR UGA IRQ POL CAN MAR SAU AUS'.split(' ');
const money = (usd: number) => `$${usd.toFixed(usd < 1 ? 3 : 2)}`;
const of = (countries: CountryPrice[], verdict: Verdict) => countries.filter((c) => c.verdict === verdict);
const heldBack = (c: CountryPrice) => reasonHeld(c, badRate);

const lines = [
  '# Data check report', '',
  `Run on ${today}. Shop prices only, converted to US dollars at the rate for each price's date. For everything that is missing, see \`gaps.md\`.`, '',
  '"Two datasets agree" means two collectors match and share no identical prices. It is not proof: WFP lists government agencies as contributors in most countries, so both may trace back to the same office.', '',
  '| Good | Unit | Countries | Two datasets agree | One source | Disagreement settled | Disputed | Uneven | Unusual | Too old | Average | Newest |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|',
];
for (const [good, all] of goods) {
  const shown = all.filter(usable);
  const average = shown.reduce((sum, c) => sum + c.headline.usd, 0) / shown.length;
  const newest = shown.reduce((d, c) => (c.headline.date > d ? c.headline.date : d), '');
  const unusual = all.filter((c) => c.unusual && (c.verdict === 'agrees' || c.verdict === 'single-source'));
  lines.push(`| ${good.name} | ${good.unit} | ${shown.length} | ${of(shown, 'agrees').length} | ${of(shown, 'single-source').length} | ${of(shown, 'settled').length} | ${of(all, 'disputed').length} | ${of(all, 'uneven').length} | ${unusual.length} | ${of(all, 'stale').length} | ${shown.length ? money(average) : '-'} | ${newest || '-'} |`);
}
for (const [good, all] of goods) {
  if (!all.length) continue;
  const current = all.filter((c) => c.verdict !== 'stale');
  lines.push('', `## ${good.name} (US dollars per ${good.unit})`, '');
  const disputed = of(all, 'disputed');
  if (disputed.length) {
    lines.push('**Held back, independent sources disagree:**', '');
    for (const c of disputed) lines.push(`- ${name(c.iso3)}: ${c.sources.map((s) => `${s.source} ${money(s.usd)} (${s.date.slice(0, 7)}, ${s.varieties.slice(0, 3).join('; ')})`).join(' / ')}`);
    lines.push('');
  }
  const settled = of(all, 'settled');
  if (settled.length) {
    lines.push('**Disagreements settled in favour of the statistics office:**', '');
    for (const c of settled) lines.push(`- ${name(c.iso3)}: ${c.note}`);
    lines.push('');
  }
  const uneven = of(all, 'uneven');
  if (uneven.length) lines.push(`**Held back, markets too far apart to be a pump price:** ${uneven.map((c) => `${name(c.iso3)} (${money(c.headline.low * c.headline.usd / c.headline.price)} to ${money(c.headline.high * c.headline.usd / c.headline.price)})`).join(', ')}`, '');
  const unusual = current.filter((c) => c.unusual && (c.verdict === 'agrees' || c.verdict === 'single-source'));
  if (unusual.length) lines.push(`**Held back, unusually high or low:** ${unusual.map((c) => `${name(c.iso3)} ${money(c.headline.usd)}`).join(', ')}`, '');
  lines.push(`**Prices:** ${all.filter(usable).map((c) => `${name(c.iso3)} ${money(c.headline.usd)} (${c.headline.source}${c.verdict === 'agrees' ? ', two agree' : ''}, ${c.headline.date.slice(0, 7)})`).join('; ') || 'none'}`);
}

lines.push('', '# Crude oil (world benchmarks, US dollars per barrel)', '', crude.map((c) => `${c.name} $${c.price.toFixed(2)} (${c.month})`).join(', ') || 'Not loaded.');

const rates = new Map<string, number>();
for (const [, countries] of goods) for (const c of countries) for (const s of c.sources) {
  if (s.impliedRate) rates.set(c.iso3, Math.max(rates.get(c.iso3) ?? 0, ratio(s.impliedRate, s.price / s.usd)));
}
const parallel = [...rates].filter(([, r]) => r > 1.1).sort((a, b) => b[1] - a[1]);
lines.push('', '# Exchange rates', '', `Countries where FAO or WFP used a rate more than 10% away from the official one: ${parallel.map(([c, r]) => `${name(c)} (${r.toFixed(2)}x)`).join(', ') || 'none'}.`);
lines.push('', `Held back entirely, because most goods there look far too expensive at the official rate: ${[...badRate].map(([c, l]) => `${name(c)} (typically ${l.toFixed(1)}x the world's middle price)`).join(', ') || 'none'}.`);
lines.push('', `Currencies with no exchange rate, so left out: ${[...withoutRate].join(', ') || 'none'}.`);
if (problems.length) lines.push('', '# Sources that failed', '', ...problems.map((p) => `- ${p}`));

// -------------------------------------------------------------------- gaps

/** Goods at least one country has a usable price for: the choices the site can offer. */
const offered = [...goods].filter(([, all]) => all.some(usable));

/** One country's goods: which it has, which are held back and why, and which no source covers. */
function coverage(iso3: string) {
  const have: string[] = [], held: string[] = [], missing: string[] = [];
  for (const [good, all] of offered) {
    const price = all.find((c) => c.iso3 === iso3);
    const reason = price && heldBack(price);
    if (!price) missing.push(good.name);
    else if (reason) held.push(`${good.name} (${reason})`);
    else have.push(good.name);
  }
  return { have, held, missing };
}

const everyone = COUNTRIES.map((iso3) => ({ iso3, ...coverage(iso3) }));
const nothing = everyone.filter((c) => !c.have.length && !c.held.length);
const gaps = [
  '# Gaps', '', `Run on ${today}. A country is grey on the map for every good listed here. Prices we do have are in \`report.md\`.`, '',
  `"Missing" means none of our free sources has a current price. "Held back" means we have a price but do not trust it, with the reason.`,
  '', '## Large countries', '', '| Country | Has | Missing | Held back |', '|---|---|---|---|',
];
const row = (c: (typeof everyone)[number]) =>
  `| ${name(c.iso3)} | ${c.have.length} of ${offered.length} | ${c.missing.length === offered.length ? 'Everything' : c.missing.join(', ') || '-'} | ${c.held.join(', ') || '-'} |`;
for (const iso3 of LARGE) gaps.push(row(everyone.find((c) => c.iso3 === iso3)!));
gaps.push('', '## Every country', '', `**No price at all (${nothing.length}):** ${nothing.map((c) => name(c.iso3)).join(', ')}`, '',
  '| Country | Has | Missing | Held back |', '|---|---|---|---|', ...everyone.filter((c) => c.have.length || c.held.length).map(row));

const out = join(import.meta.dirname, 'out');
await mkdir(out, { recursive: true });
await writeFile(join(out, 'report.md'), `${lines.join('\n')}\n`);
await writeFile(join(out, 'gaps.md'), `${gaps.join('\n')}\n`);
// Every series behind every price is in site.json, up to 12 per dataset; here only how many there were, to keep the file small.
const brief = (s: SourcePrice) => { const { figures, ...rest } = s; return { ...rest, series: figures.length }; };
const briefly = (c: CountryPrice) => ({ ...c, headline: brief(c.headline), sources: c.sources.map(brief) });
// The sources read (crude oil's too) and the ones that failed, for check-run.ts to judge the run by.
await writeFile(join(out, 'latest.json'), JSON.stringify({ checked: today, sources: read.length + 1, failed: problems, crude, goods: Object.fromEntries([...goods].map(([g, c]) => [g.id, c.map(briefly)])) }, null, 1));
// What the site reads: every price with its sources, links and licence, and the reason for any held back.
await writeFile(join(out, 'site.json'), JSON.stringify(siteData(goods, badRate, crude, today)));
console.log(`${[...goods].reduce((n, [, all]) => n + all.filter(usable).length, 0)} usable prices, ${new Set([...goods].flatMap(([, all]) => all.filter(usable).map((c) => c.iso3))).size} countries`);
console.log([...goods].map(([g, all]) => `  ${g.name}: ${all.filter(usable).length}`).join('\n'));
const unnamed = [...new Set([...goods].flatMap(([, all]) => all.map((c) => c.iso3)))].filter((c) => !COUNTRIES.includes(c));
if (unnamed.length) console.log('NOT IN THE COUNTRY LIST', unnamed);
if (problems.length) console.log('FAILED SOURCES', problems);
closeBrowser();
