export type GoodId =
  | 'rice' | 'wheat-flour' | 'maize' | 'sugar' | 'cooking-oil' | 'milk' | 'eggs'
  | 'potatoes' | 'onions' | 'tomatoes' | 'beans' | 'chicken' | 'beef'
  | 'petrol' | 'diesel' | 'electricity' | 'natural-gas';

/** One published shop price, already converted to the good's standard unit but still in local currency. */
export interface Observation {
  good: GoodId;
  iso3: string;
  /** Date the price refers to, YYYY-MM-DD. */
  date: string;
  /** Local currency per standard unit. */
  price: number;
  /** The figure exactly as published, for whatever quantity the source quoted. */
  quoted: number;
  /** That quantity as the source wrote it, such as "50 KG", when the source states one apart from the product's name. */
  unit?: string;
  /** What `quoted` is counted in when that is not `currency` itself, such as "NZ cents" for a price published in cents. */
  quotedIn?: string;
  currency: string;
  /** The source's own US dollar figure per standard unit, kept to check our exchange rates. */
  publishedUsd?: number;
  /** The dataset we fetched it from. */
  source: SourceId;
  /** Who collected the price. Two datasets are independent only if this differs. */
  origin: string;
  variety: string;
  market: string;
  /** Where a person can see this figure for themselves: the table, series, file or page it was read from. */
  url: string;
}

export type SourceId =
  | 'fao' | 'wfp' | 'eu-oil' | 'eurostat' | 'bls' | 'statcan' | 'ons' | 'pricecatcher' | 'mys-fuel' | 'csb-lv' | 'insee' | 'ofgem'
  | 'cne-mx' | 'knbs' | 'epra' | 'estat-jp' | 'cso-ie' | 'czso' | 'mapa-es' | 'anp-br' | 'nso-mn' | 'singstat' | 'fso-ch' | 'mbie-nz' | 'statssa';
