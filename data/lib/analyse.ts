import type { Good } from '../goods.ts';
import type { Observation } from './types.ts';

/** A country's price according to one dataset. */
export interface SourcePrice {
  source: Observation['source'];
  origins: string[];
  date: string;
  currency: string;
  /** Local currency per standard unit. */
  price: number;
  usd: number;
  low: number;
  high: number;
  prices: number;
  varieties: string[];
  /** Every series this price was averaged from, as published, with where a person can see it. */
  figures: Figure[];
  /** Local currency per dollar implied by the source's own dollar figures. */
  impliedRate: number | null;
  /**
   * Set when every market's price has been identical for four months or more: the month it last changed. Such prices
   * were probably carried forward rather than collected again, so their age counts from this date.
   */
  unchangedSince: string | null;
}

/** One series' newest figure exactly as its dataset published it, so a reader can find the same number at the source. */
export interface Figure {
  market: string;
  variety: string;
  origin: string;
  date: string;
  /** The figure as published, for `unit` when the source states one. */
  quoted: number;
  unit: string | null;
  /** What `quoted` and `history` are counted in, when not the price's currency, such as "NZ cents". */
  quotedIn: string | null;
  /** Where to see this series: FAO's answer for the one series, or the table or file it is in. */
  url: string;
  /** The series' figure in each of the last `HISTORY_MONTHS` months up to `date`, oldest first; null for a month without one. */
  history: (number | null)[];
}

/** Months of history kept for each figure: about as far back as prices are loaded. */
export const HISTORY_MONTHS = 6;

/**
 * `agrees` means two datasets match and share no data we can detect. It does not prove they are independent.
 * `settled` means they disagreed and the statistics office's figure was used, for the reasons in `note`.
 * `held` means a person checked the price and found it wrong, as `note` explains.
 */
export type Verdict = 'agrees' | 'single-source' | 'settled' | 'disputed' | 'uneven' | 'stale' | 'held';

/** Read straight from a government's own statistics, price survey or regulator, or the EU, so always shown when current. */
export const OFFICIAL = new Set<Observation['source']>([
  'bls', 'statcan', 'ons', 'eurostat', 'eu-oil', 'pricecatcher', 'mys-fuel', 'csb-lv', 'insee', 'ofgem', 'cne-mx', 'knbs', 'epra', 'estat-jp',
  'cso-ie', 'czso', 'mapa-es', 'anp-br', 'nso-mn', 'singstat', 'fso-ch', 'mbie-nz', 'statssa',
]);

/** Collectors that are national statistics offices, as FAO names them. */
const STATISTICS_OFFICE = /statisti|estad[ií]stic/i;
/**
 * Largest gap a statistics office can settle. Beyond it the two are probably measuring different products or places,
 * so the price is held back for a person to look at.
 */
const MAX_SETTLED_GAP = 2;
/** Months a market's price must stay identical before we stop trusting that it was collected again. */
const REPEATED_MONTHS = 4;

export const ratio = (a: number, b: number) => Math.max(a, b) / Math.min(a, b);
export const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/**
 * Averages one dataset's newest month for one country and good.
 * A published national average beats averaging whichever markets happen to be listed.
 * Prices more than five times away from the middle price are dropped as data errors.
 */
export function nationalPrice(observations: Observation[]): Omit<SourcePrice, 'usd'> | null {
  if (!observations.length) return null;
  const newest = observations.reduce((d, o) => (o.date > d ? o.date : d), '');
  let recent = observations.filter((o) => o.date.slice(0, 7) === newest.slice(0, 7));
  // A country can change currency or be quoted in two; compare like with like.
  const currencies = [...new Set(recent.map((o) => o.currency))]
    .map((c) => recent.filter((o) => o.currency === c)).sort((a, b) => b.length - a.length);
  recent = currencies[0];
  const averages = recent.filter((o) => /national average/i.test(o.market));
  if (averages.length) recent = averages;
  const middle = median(recent.map((o) => o.price));
  const kept = recent.filter((o) => ratio(o.price, middle) <= 5);
  const sameCurrency = observations.filter((o) => o.currency === kept[0].currency);
  const values = kept.map((o) => o.price);
  const rates = kept.flatMap((o) => (o.publishedUsd ? [o.price / o.publishedUsd] : []));
  return {
    source: kept[0].source,
    origins: [...new Set(kept.map((o) => o.origin))],
    date: newest,
    currency: kept[0].currency,
    price: mean(values),
    low: Math.min(...values),
    high: Math.max(...values),
    prices: values.length,
    varieties: [...new Set(kept.map((o) => o.variety))],
    figures: figures(kept, sameCurrency),
    impliedRate: rates.length ? median(rates) : null,
    unchangedSince: unchangedSince(sameCurrency, kept),
  };
}

const monthBefore = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

const latest = (list: Observation[]) => list.reduce((a, b) => (b.date > a.date ? b : a));

/**
 * One row per series used: its newest figure and its recent months. Weekly series give the month's last figure.
 * National averages come first, then markets by name.
 */
function figures(kept: Observation[], history: Observation[]): Figure[] {
  const key = (o: Observation) => [o.url, o.market, o.variety, o.origin, o.unit ?? ''].join('|');
  const series = Map.groupBy(history, key);
  const months = [latest(kept).date.slice(0, 7)];
  while (months.length < HISTORY_MONTHS) months.unshift(monthBefore(months[0]));
  const national = (f: Figure) => Number(/national average/i.test(f.market));
  return [...Map.groupBy(kept, key).values()].map((group) => {
    const newest = latest(group);
    const byMonth = Map.groupBy(series.get(key(newest)) ?? group, (o) => o.date.slice(0, 7));
    return {
      market: newest.market, variety: newest.variety, origin: newest.origin, date: newest.date, quoted: newest.quoted,
      unit: newest.unit ?? null, quotedIn: newest.quotedIn ?? null, url: newest.url,
      history: months.map((m) => (byMonth.has(m) ? latest(byMonth.get(m)!).quoted : null)),
    };
  }).sort((a, b) => national(b) - national(a) || a.market.localeCompare(b.market) || a.variety.localeCompare(b.variety));
}

/** The month prices last changed, if every market in the newest month has repeated one figure for four months or more. */
function unchangedSince(history: Observation[], newest: Observation[]): string | null {
  const byMarket = Map.groupBy(history, (o) => `${o.market}|${o.variety}`);
  let since = '';
  for (const key of new Set(newest.map((o) => `${o.market}|${o.variety}`))) {
    const monthly = new Map<string, number>();
    for (const o of [...byMarket.get(key)!].sort((a, b) => a.date.localeCompare(b.date))) monthly.set(o.date.slice(0, 7), o.quoted);
    let month = [...monthly.keys()].at(-1)!;
    let run = 1;
    while (monthly.get(monthBefore(month)) === monthly.get(month)) { month = monthBefore(month); run++; }
    if (run < REPEATED_MONTHS) return null;
    if (month > since) since = month;
  }
  return since ? `${since}-01` : null;
}

/** Whether a price is recent enough to show, counting repeated prices from when they last changed. */
export const isFresh = (good: Good, p: SourcePrice, today: string) =>
  daysBetween(OFFICIAL.has(p.source) || good.regulated ? p.date : p.unchangedSince ?? p.date, today) <= good.maxAgeDays;

/**
 * Two datasets back each other up only if different organisations collected the prices.
 * Identical figures mean both republish the same original, whatever they say.
 */
export const independent = (a: SourcePrice, b: SourcePrice) =>
  !a.origins.some((o) => b.origins.some((p) => sameCollector(o, p))) && !(a.currency === b.currency && ratio(a.price, b.price) < 1.001);

/** Collectors are named differently by different datasets: FAO calls Mongolia's office "National Statistical Office". */
const collectorKey = (name: string) => name.toLowerCase().replace(/statistical/g, 'statistics').replace(/[^a-z]/g, '');
export const sameCollector = (a: string, b: string) => collectorKey(a) === collectorKey(b);

/** Share of identical prices above which two datasets must be drawing on the same original. */
const SAME_DATA = 0.2;

/**
 * WFP republishes many ministry figures, as FAO does, and its files do not say which prices those are.
 * Checks how many of the smaller dataset's prices turn up, to the cent and in the same month, in the other.
 */
export function sharesData(a: Observation[], b: Observation[]): boolean {
  const converted = (o: Observation) => `${o.date.slice(0, 7)}|${o.currency}|p${o.price.toFixed(2)}`;
  // A copy can carry the figure but lose its unit, as WFP's Bolivian prices per arroba labelled "KG" do.
  // Whole numbers are left out here, because round prices for different quantities match by chance.
  const quoted = (o: Observation) => (Number.isInteger(o.quoted) ? '' : `${o.date.slice(0, 7)}|${o.currency}|q${o.quoted.toFixed(2)}`);
  const [small, large] = a.length <= b.length ? [a, b] : [b, a];
  if (!small.length) return false;
  const known = new Set(large.flatMap((o) => [converted(o), quoted(o)]).filter(Boolean));
  return small.filter((o) => known.has(converted(o)) || known.has(quoted(o))).length / small.length >= SAME_DATA;
}

/** `prices` must be sorted with the preferred dataset first. */
export interface Judgement {
  verdict: Verdict;
  spread: number | null;
  /** The price to show. */
  headline: SourcePrice;
  note?: string;
}

/**
 * `prices` must be sorted with the preferred dataset first.
 * When independent datasets disagree, a statistics office's figure is used over the others: in the 66 countries FAO
 * and WFP both cover, prices collected by statistics offices had a third of the one-month errors of WFP's (2023-2026).
 */
export function judge(good: Good, prices: SourcePrice[], today: string, sameData = false): Judgement {
  const fresh = prices.filter((p) => isFresh(good, p, today));
  if (!fresh.length) return { verdict: 'stale', spread: null, headline: prices[0] };
  const headline = fresh[0];
  let spread: number | null = null;
  if (!sameData) for (const a of fresh) for (const b of fresh) if (a !== b && independent(a, b)) spread = Math.max(spread ?? 0, ratio(a.usd, b.usd));
  // Meant for market surveys in shortages; a government's own list of every station's price is spread out by design.
  if (good.maxMarketRange && !OFFICIAL.has(headline.source) && headline.high / headline.low > good.maxMarketRange) return { verdict: 'uneven', spread, headline };
  if (spread === null) return { verdict: 'single-source', spread, headline };
  if (spread <= good.tolerance) return { verdict: 'agrees', spread, headline };
  const office = fresh.filter((p) => p.origins.every((o) => STATISTICS_OFFICE.test(o)));
  const others = fresh.filter((p) => !office.includes(p));
  // Settling is for a statistics office against a copy or a market survey. When the other figure is read straight from a
  // government too, neither is overruled: the preferred one is shown and the disagreement is left visible.
  const overrules = !others.some((p) => OFFICIAL.has(p.source));
  if (office.length && others.length && overrules && spread <= MAX_SETTLED_GAP && office.every((p) => ratio(p.usd, office[0].usd) <= good.tolerance)) {
    const usd = (p: SourcePrice) => `$${p.usd.toFixed(2)}`;
    const note = `${office[0].origins.join(', ')} (${usd(office[0])}) used over ${others.map((p) => `${p.source.toUpperCase()} (${usd(p)})`).join(' and ')}`;
    return { verdict: 'settled', spread, headline: office[0], note };
  }
  return { verdict: 'disputed', spread, headline };
}

/**
 * For sources listing every shop or station: drops prices more than twice or under half the item's national middle
 * price. In Malaysia in November 2026 that was 45 of 39,700 shop prices, nearly all a bigger pack's price entered against
 * a smaller one (RM 30.90 for a 1 kg bottle of oil, the price of 5 kg), which would otherwise show as the lowest and
 * highest prices.
 */
export function withoutEntryErrors(observations: Observation[]): Observation[] {
  const middle = new Map([...Map.groupBy(observations, (o) => o.variety)].map(([item, list]) => [item, median(list.map((o) => o.price))]));
  return observations.filter((o) => ratio(o.price, middle.get(o.variety)!) <= 2);
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
