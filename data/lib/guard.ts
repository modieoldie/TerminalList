/**
 * Whether a run of the pipeline is fit to publish. A source that fails doesn't stop a run, so on a bad day (the network
 * down, a publisher's site broken or changed) a run would replace good prices with a page that is missing them. This
 * compares the run with the last published one and gives the reasons to keep the old one instead.
 */
import { usable, type CountryPrice } from './decide.ts';

/** data/out/latest.json, as far as this needs it. Its prices keep how many series they had in place of the figures. */
export interface Run {
  checked: string;
  /** How many sources the run read, and the ones that failed as "id: reason". Older runs don't record these. */
  sources?: number;
  failed?: string[];
  goods: Record<string, CountryPrice[]>;
}

export const LIMITS = {
  /** The share of the shown prices, and of the countries with a shown price, that a run may lose. */
  drop: 0.1,
  /** The share of one good's shown prices that a run may lose, for goods that had at least `goodMin`. */
  goodDrop: 0.25,
  goodMin: 8,
  /** The share of the sources that may fail. */
  failed: 0.25,
};

export interface Summary { prices: number; countries: number; byGood: Record<string, number> }

/** How many prices the site shows, in all and for each good, and how many countries have at least one. */
export function summarise(run: Run): Summary {
  const byGood: Record<string, number> = {};
  const countries = new Set<string>();
  for (const [good, list] of Object.entries(run.goods)) {
    const shown = list.filter(usable);
    byGood[good] = shown.length;
    for (const c of shown) countries.add(c.iso3);
  }
  return { prices: Object.values(byGood).reduce((sum, n) => sum + n, 0), countries: countries.size, byGood };
}

/** Why `run` should not replace `last`, the last published run (null if there is none). None means publish it. */
export function reasonsToRefuse(last: Run | null, run: Run): string[] {
  const reasons: string[] = [];
  const after = summarise(run);
  if (!after.prices) reasons.push('the run has no prices to show');
  const failed = run.failed ?? [];
  if (run.sources && failed.length > run.sources * LIMITS.failed) reasons.push(`${failed.length} of ${run.sources} sources failed`);
  if (!last) return reasons;

  const before = summarise(last);
  const lost = (was: number, now: number) => (was ? 1 - now / was : 0);
  if (lost(before.prices, after.prices) > LIMITS.drop) reasons.push(`shown prices fell from ${before.prices} to ${after.prices}`);
  if (lost(before.countries, after.countries) > LIMITS.drop) {
    reasons.push(`countries with a price fell from ${before.countries} to ${after.countries}`);
  }
  for (const [good, was] of Object.entries(before.byGood)) {
    const now = after.byGood[good] ?? 0;
    if (was >= LIMITS.goodMin && lost(was, now) > LIMITS.goodDrop) reasons.push(`${good} prices fell from ${was} to ${now}`);
  }
  return reasons;
}
