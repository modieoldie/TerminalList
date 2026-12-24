import type { GoodId } from './lib/types.ts';
import type { StandardUnit } from './lib/units.ts';

export interface Good {
  id: GoodId;
  name: string;
  unit: StandardUnit;
  /** Matches FAO and WFP commodity names. Absent when neither carries the good. */
  include?: RegExp;
  exclude?: RegExp;
  /** Lets a price per kg be used for a good sold by the litre. */
  density?: number;
  /** Largest ratio between two independent sources that still counts as agreement. */
  tolerance: number;
  /**
   * Largest ratio between a country's dearest and cheapest market. Fuel beyond this means shortages:
   * the survey is recording street sellers, not the pump price.
   */
  maxMarketRange?: number;
  /** Prices older than this many days are stale. */
  maxAgeDays: number;
  /** Set by governments, so a price can rightly stay the same for months. */
  regulated?: boolean;
}

const FOOD = { tolerance: 1.35, maxAgeDays: 140 };
const FUEL = { tolerance: 1.15, maxMarketRange: 1.5, maxAgeDays: 100, regulated: true };

export const GOODS: Good[] = [
  { id: 'rice', name: 'Rice', unit: 'kg', include: /^rice\b/i, exclude: /flour|paddy|bran|noodle|cake/i, ...FOOD },
  { id: 'wheat-flour', name: 'Wheat flour', unit: 'kg', include: /^wheat\b.*flour/i, ...FOOD },
  { id: 'maize', name: 'Maize', unit: 'kg', include: /^maize\b/i, exclude: /flour|meal|oil|seed|feed|cob|fresh|bran/i, ...FOOD },
  { id: 'sugar', name: 'Sugar', unit: 'kg', include: /^sugar\b/i, exclude: /jaggery|gur|cane|beet/i, ...FOOD },
  {
    id: 'cooking-oil', name: 'Cooking oil', unit: 'litre', density: 0.92, ...FOOD,
    include: /^(vegetable|sunflower|soybean|palm) oil|^oil$|^oil \((vegetable|sunflower|soybean|palm|cooking)/i,
    exclude: /palm nut|kernel/i,
  },
  { id: 'milk', name: 'Milk', unit: 'litre', density: 1.03, include: /^milk\b/i, exclude: /powder|condensed|camel|infant|manufactured|goat|soy/i, ...FOOD },
  { id: 'eggs', name: 'Eggs', unit: '10 eggs', include: /^eggs\b/i, exclude: /duck|quail/i, ...FOOD },
  { id: 'potatoes', name: 'Potatoes', unit: 'kg', include: /^potato(es)?\b/i, exclude: /sweet|chips|frozen/i, ...FOOD },
  { id: 'onions', name: 'Onions', unit: 'kg', include: /^onions?\b/i, exclude: /spring|leaves|powder/i, ...FOOD },
  { id: 'tomatoes', name: 'Tomatoes', unit: 'kg', include: /^tomato(es)?\b/i, exclude: /dried|paste|canned|sauce/i, ...FOOD },
  { id: 'beans', name: 'Dry beans', unit: 'kg', include: /^beans\b/i, exclude: /green|fresh|canned|soy|flour/i, ...FOOD },
  { id: 'chicken', name: 'Chicken', unit: 'kg', include: /^(chicken|poultry)\b|^meat \(chicken/i, exclude: /live|legs|processed|feet|wing|egg|feed/i, ...FOOD },
  { id: 'beef', name: 'Beef', unit: 'kg', include: /^beef\b|^meat \(beef/i, exclude: /canned|live|liver|chops|minced/i, ...FOOD },
  { id: 'petrol', name: 'Petrol', unit: 'litre', include: /^fuel \((petrol|super petrol|gasoline)/i, exclude: /parallel|subsidi/i, ...FUEL },
  { id: 'diesel', name: 'Diesel', unit: 'litre', include: /^fuel \(diesel/i, exclude: /parallel|subsidi|heating/i, ...FUEL },
  { id: 'electricity', name: 'Electricity (household)', unit: 'kWh', tolerance: 1.25, maxAgeDays: 400, regulated: true },
  { id: 'natural-gas', name: 'Natural gas (household)', unit: 'kWh', tolerance: 1.25, maxAgeDays: 400, regulated: true },
];

export function goodFor(commodityName: string): Good | undefined {
  const name = commodityName.trim();
  return GOODS.find((g) => g.include?.test(name) && !g.exclude?.test(name));
}
