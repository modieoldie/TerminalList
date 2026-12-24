import { CATALOGUE, type SourceInfo } from '../catalogue.ts';
import type { Good } from '../goods.ts';
import type { Benchmark } from '../sources/official.ts';
import type { Figure, SourcePrice, Verdict } from './analyse.ts';
import { COUNTRIES, countryName } from './countries.ts';
import { heldBack, type CountryPrice } from './decide.ts';
import type { GoodId, SourceId } from './types.ts';

/** Figures listed for one dataset's price. WFP can have dozens of markets. */
const MAX_FIGURES = 12;

/** One dataset's figure for a country and good, as the site shows it. */
export interface SiteSource {
  source: SourceId;
  /** Who collected the prices. */
  origins: string[];
  date: string;
  currency: string;
  /** Local currency per standard unit, and the same in US dollars. */
  price: number;
  usd: number;
  /** Local currency per US dollar used for the conversion, on the price's date. */
  rate: number;
  low: number;
  high: number;
  /** How many market, shop or regional prices were averaged. */
  prices: number;
  varieties: string[];
  /** The figures averaged, as published, each with where to see it. Always includes the cheapest and the dearest. */
  figures: Figure[];
  /** Figures averaged but not listed. */
  moreFigures: number;
  unchangedSince: string | null;
}

export interface SitePrice {
  iso3: string;
  /** Whether the price passes every check and is shown on the map. */
  shown: boolean;
  /** Why it is held back, when it is. */
  reason: string | null;
  verdict: Verdict;
  /** Largest ratio between independent datasets, when there are two. */
  spread: number | null;
  note: string | null;
  /** The index in `sources` of the figure shown. */
  headline: number;
  sources: SiteSource[];
}

export interface SiteData {
  checked: string;
  goods: { id: GoodId; name: string; unit: string }[];
  countries: Record<string, string>;
  sources: Partial<Record<SourceId, SourceInfo>>;
  prices: Partial<Record<GoodId, SitePrice[]>>;
  crude: Benchmark[];
}

const round = (n: number) => Number(n.toPrecision(6));

/** National averages, then the cheapest and dearest series, then the rest by name, up to MAX_FIGURES; listed by name. */
function pick(figures: Figure[]): Figure[] {
  if (figures.length <= MAX_FIGURES) return figures;
  const national = figures.filter((f) => /national average/i.test(f.market));
  const byPrice = [...figures].sort((a, b) => a.quoted - b.quoted);
  const chosen = new Set([...national, byPrice[0], byPrice.at(-1)!, ...figures]);
  const kept = [...chosen].slice(0, MAX_FIGURES);
  return figures.filter((f) => kept.includes(f));
}

const roundFigure = (f: Figure): Figure => ({ ...f, quoted: round(f.quoted), history: f.history.map((v) => v === null ? null : round(v)) });

function siteSource(s: SourcePrice): SiteSource {
  if (!s.figures.length || s.figures.some((f) => !f.url)) throw new Error(`A ${s.source} price for ${s.date} has no link to check it`);
  return {
    source: s.source, origins: s.origins, date: s.date, currency: s.currency, price: round(s.price), usd: round(s.usd),
    rate: round(s.price / s.usd), low: round(s.low), high: round(s.high), prices: s.prices, varieties: s.varieties,
    figures: pick(s.figures).map(roundFigure), moreFigures: Math.max(0, s.figures.length - MAX_FIGURES), unchangedSince: s.unchangedSince,
  };
}

/**
 * Everything the site shows, including prices held back and why, so a reader can judge each figure. Every price must
 * name a source in the catalogue and link to where it can be checked, or nothing is written.
 */
export function siteData(goods: Map<Good, CountryPrice[]>, badRate: ReadonlyMap<string, number>, crude: Benchmark[], checked: string): SiteData {
  const used = new Set<SourceId>();
  const prices: SiteData['prices'] = {};
  for (const [good, countries] of goods) {
    prices[good.id] = countries.map((c) => {
      for (const s of c.sources) {
        if (!CATALOGUE[s.source]) throw new Error(`Source ${s.source} is not in the catalogue`);
        used.add(s.source);
      }
      const reason = heldBack(c, badRate);
      const headline = c.sources.indexOf(c.headline);
      if (headline < 0) throw new Error(`${good.id} in ${c.iso3}: the price shown is not one of its sources`);
      return {
        iso3: c.iso3, shown: reason === null, reason, verdict: c.verdict, spread: c.spread && round(c.spread), note: c.note ?? null,
        headline, sources: c.sources.map(siteSource),
      };
    });
  }
  const iso3s = new Set([...COUNTRIES, ...Object.values(prices).flatMap((list) => list!.map((p) => p.iso3))]);
  return {
    checked,
    goods: [...goods.keys()].map((g) => ({ id: g.id, name: g.name, unit: g.unit })),
    countries: Object.fromEntries([...iso3s].map((iso3) => [iso3, countryName(iso3)])),
    sources: Object.fromEntries([...used].map((id) => [id, CATALOGUE[id]])),
    prices, crude,
  };
}
