import { OFFICIAL, type SourcePrice, type Verdict } from './analyse.ts';

/** One country's price for one good, with every dataset that has one. */
export interface CountryPrice {
  iso3: string;
  verdict: Verdict;
  spread: number | null;
  unusual: boolean;
  headline: SourcePrice;
  sources: SourcePrice[];
  /** Why a disagreement was settled the way it was, or why a person held the price back. */
  note?: string;
}

/**
 * Whether a price is shown. A government's own figure only has to be current and not found wrong by hand: the other
 * checks exist to catch conversion and currency errors in FAO's and WFP's copies, which must also pass them.
 */
export const usable = (c: CountryPrice) => OFFICIAL.has(c.headline.source)
  ? c.verdict !== 'stale' && c.verdict !== 'held'
  : (c.verdict === 'agrees' || c.verdict === 'single-source' || c.verdict === 'settled') && !c.unusual;

/** Why a price we have is not shown, in words a reader can follow, or null if it is shown. */
export function heldBack(c: CountryPrice, badRate: ReadonlyMap<string, number>): string | null {
  if (usable(c)) return null;
  if (c.verdict === 'stale') return c.headline.unchangedSince && !OFFICIAL.has(c.headline.source)
    ? `unchanged since ${c.headline.unchangedSince.slice(0, 7)}, probably not collected again`
    : `too old, ${c.headline.date.slice(0, 7)}`;
  if (badRate.has(c.iso3)) return 'exchange rate unreliable';
  if (c.verdict === 'disputed') return 'sources disagree';
  if (c.verdict === 'held') return `checked by hand and wrong: ${c.note}`;
  if (c.verdict === 'uneven') return 'markets too far apart';
  return 'unusually high or low';
}
