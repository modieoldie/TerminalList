import type { GoodId, SourceId } from './lib/types.ts';

/**
 * Prices a person checked and found wrong, held back with the reason. Each entry names the dataset, so a correct figure
 * from another source still shows. Remove an entry once its cause is fixed.
 */
export const HELD: { good: GoodId; iso3: string; source: SourceId; reason: string; checked: string }[] = [
  {
    good: 'cooking-oil', iso3: 'KEN', source: 'fao', checked: '2026-12-20',
    reason: "FEWS NET's Nairobi price (KES 600 a litre, unchanged since May) is 1.7 times the statistics office's national average of KES 361 for October 2026",
  },
];
