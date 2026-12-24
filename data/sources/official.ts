import { parseCsv } from '../lib/csv.ts';
import { fetchCached, fetchJson } from '../lib/http.ts';
import type { GoodId, Observation, SourceId } from '../lib/types.ts';
import { readSheet } from '../lib/xlsx.ts';
import { openZip } from '../lib/zip.ts';

const LB = 0.45359237;
const US_GALLON = 3.785411784;
const KWH_PER_THERM = 29.3071;

/** `url` is where a person can check the figure; a series with its own page can give that instead. */
const national = (source: SourceId, origin: string, iso3: string, currency: string, url: string) =>
  (good: GoodId, variety: string, date: string, price: number, link = url): Observation =>
    ({ good, iso3, date, price, quoted: price, currency, source, origin, variety, market: 'National average', url: link });

// ---------------------------------------------------------------- European Union

const EU: Record<string, string> = {
  Austria: 'AUT', Belgium: 'BEL', Bulgaria: 'BGR', Croatia: 'HRV', Cyprus: 'CYP', Czechia: 'CZE', Denmark: 'DNK',
  Estonia: 'EST', Finland: 'FIN', France: 'FRA', Germany: 'DEU', Greece: 'GRC', Hungary: 'HUN', Ireland: 'IRL',
  Italy: 'ITA', Latvia: 'LVA', Lithuania: 'LTU', Luxembourg: 'LUX', Malta: 'MLT', Netherlands: 'NLD', Poland: 'POL',
  Portugal: 'PRT', Romania: 'ROU', Slovakia: 'SVK', Slovenia: 'SVN', Spain: 'ESP', Sweden: 'SWE',
};

/** European Commission Weekly Oil Bulletin: pump prices including tax, in euro per 1000 litres. */
const OIL_BULLETIN = 'https://energy.ec.europa.eu/document/download/264c2d0f-f161-4ea3-a777-78faae59bea0_en';

export async function loadEuOil(): Promise<Observation[]> {
  const file = await fetchCached(OIL_BULLETIN);
  const [headings, units, ...rows] = readSheet(file, 'Sheet1');
  const date = units.A;
  if (!/Euro-super 95/.test(headings.B) || !/automobile/i.test(headings.C) || units.B !== '1000 l' || !/^\d{4}-\d\d-\d\d$/.test(date)) {
    throw new Error('The EU Oil Bulletin changed its layout');
  }
  return rows.flatMap((row) => {
    const iso3 = EU[row.A?.trim()];
    if (!iso3) return [];
    const make = national('eu-oil', 'National ministries via European Commission', iso3, 'EUR', OIL_BULLETIN);
    return [make('petrol', 'Euro-super 95', date, Number(row.B) / 1000), make('diesel', 'Automotive diesel', date, Number(row.C) / 1000)];
  }).filter((o) => o.price > 0);
}

/** Eurostat uses its own two-letter codes for Greece (EL) and the UK (UK). */
const EUROSTAT_AREAS: Record<string, string> = {
  AT: 'AUT', BE: 'BEL', BG: 'BGR', HR: 'HRV', CY: 'CYP', CZ: 'CZE', DK: 'DNK', EE: 'EST', FI: 'FIN', FR: 'FRA', DE: 'DEU',
  EL: 'GRC', HU: 'HUN', IE: 'IRL', IT: 'ITA', LV: 'LVA', LT: 'LTU', LU: 'LUX', MT: 'MLT', NL: 'NLD', PL: 'POL', PT: 'PRT',
  RO: 'ROU', SK: 'SVK', SI: 'SVN', ES: 'ESP', SE: 'SWE', IS: 'ISL', LI: 'LIE', NO: 'NOR', UK: 'GBR', ME: 'MNE', MD: 'MDA',
  MK: 'MKD', GE: 'GEO', AL: 'ALB', RS: 'SRB', TR: 'TUR', UA: 'UKR', XK: 'XKX', BA: 'BIH', AM: 'ARM', AZ: 'AZE',
};

interface JsonStat {
  id: string[];
  size: number[];
  dimension: Record<string, { category: { index: Record<string, number> } }>;
  value: Record<string, number>;
}

async function eurostat(dataset: string, filter: string, good: GoodId, variety: string): Promise<Observation[]> {
  const data = await fetchJson<JsonStat>(
    `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${dataset}?format=JSON&lang=EN&${filter}&sinceTimePeriod=2025-S2`);
  const last = data.id.length - 1;
  if (data.id[last] !== 'time' || data.id[last - 1] !== 'geo' || data.size.slice(0, last - 1).some((n) => n !== 1)) {
    throw new Error(`Eurostat ${dataset} is not filtered down to one price per country`);
  }
  const observations: Observation[] = [];
  for (const [geo, g] of Object.entries(data.dimension.geo.category.index)) {
    const iso3 = EUROSTAT_AREAS[geo];
    if (!iso3) continue; // EU and euro area totals
    for (const [half, t] of Object.entries(data.dimension.time.category.index)) {
      const price = data.value[g * data.size[last] + t];
      if (!price) continue;
      const date = `${half.slice(0, 4)}-${half.endsWith('S1') ? '06-30' : '12-31'}`;
      const page = `https://ec.europa.eu/eurostat/databrowser/view/${dataset}/default/table`;
      observations.push(national('eurostat', 'National statistics office via Eurostat', iso3, 'EUR', page)(good, variety, date, price));
    }
  }
  return observations;
}

export async function loadEurostat(): Promise<Observation[]> {
  return (await Promise.all([
    eurostat('nrg_pc_204', 'currency=EUR&siec=E7000&unit=KWH&tax=I_TAX&nrg_cons=KWH2500-4999', 'electricity',
      'Household using 2,500-4,999 kWh a year, all taxes'),
    eurostat('nrg_pc_202', 'currency=EUR&siec=G3000&unit=KWH&tax=I_TAX&nrg_cons=GJ20-199', 'natural-gas',
      'Household using 20-199 GJ a year, all taxes'),
  ])).flat();
}

// ---------------------------------------------------------------- United States

const BLS_SERIES: Record<string, [GoodId, string, number]> = {
  APU0000701312: ['rice', 'White, long grain, uncooked', LB],
  APU0000701111: ['wheat-flour', 'White, all purpose', LB],
  APU0000715211: ['sugar', 'White, all sizes', LB],
  APU0000709112: ['milk', 'Fresh, whole, fortified', US_GALLON],
  APU0000708111: ['eggs', 'Grade A, large', 1.2],
  APU0000712112: ['potatoes', 'White', LB],
  APU0000712311: ['tomatoes', 'Field grown', LB],
  APU0000714233: ['beans', 'Dried, any type', LB],
  APU0000706111: ['chicken', 'Fresh, whole', LB],
  APU0000703112: ['beef', 'Ground beef, 100% beef', LB],
  APU000074714: ['petrol', 'Unleaded regular', US_GALLON],
  APU00007471A: ['diesel', 'Automotive diesel', US_GALLON],
  APU000072610: ['electricity', 'Residential', 1],
  APU000072620: ['natural-gas', 'Residential', KWH_PER_THERM],
};

/** US Bureau of Labor Statistics average prices. */
export async function loadBls(): Promise<Observation[]> {
  const year = new Date().getUTCFullYear();
  const answer = await fetchJson<{
    status: string; message: string[];
    Results: { series: { seriesID: string; data: { year: string; period: string; value: string }[] }[] };
  }>('https://api.bls.gov/publicAPI/v2/timeseries/data/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seriesid: Object.keys(BLS_SERIES), startyear: String(year - 1), endyear: String(year) }),
  });
  if (answer.status !== 'REQUEST_SUCCEEDED') throw new Error(`BLS: ${answer.message.join(' ')}`);
  const make = national('bls', 'US Bureau of Labor Statistics', 'USA', 'USD', 'https://www.bls.gov/cpi/factsheets/average-prices.htm');
  return answer.Results.series.flatMap(({ seriesID, data }) => {
    const [good, variety, size] = BLS_SERIES[seriesID];
    return data.filter((d) => /^M(0\d|1[0-2])$/.test(d.period) && Number(d.value) > 0)
      .map((d) => make(good, variety, `${d.year}-${d.period.slice(1)}-01`, Number(d.value) / size, `https://data.bls.gov/timeseries/${seriesID}`));
  });
}

// ---------------------------------------------------------------- Canada

const STATCAN_FOOD: Record<string, [GoodId, number]> = {
  'White rice, 2 kilograms': ['rice', 2],
  'Wheat flour, 2.5 kilograms': ['wheat-flour', 2.5],
  'White sugar, 2 kilograms': ['sugar', 2],
  'Vegetable oil, 3 litres': ['cooking-oil', 3],
  'Milk, 2 litres': ['milk', 2],
  'Eggs, 1 dozen': ['eggs', 1.2],
  'Potatoes, 4.54 kilograms': ['potatoes', 4.54],
  'Onions, 1.36 kilograms': ['onions', 1.36],
  'Tomatoes, per kilogram': ['tomatoes', 1],
  'Dry beans and legumes, 900 grams': ['beans', 0.9],
  'Whole chicken, per kilogram': ['chicken', 1],
  'Ground beef, per kilogram': ['beef', 1],
};

/** Statistics Canada average retail prices. */
export async function loadStatcan(since: string): Promise<Observation[]> {
  const table = async (id: string) => {
    const zip = openZip(await fetchCached(`https://www150.statcan.gc.ca/n1/tbl/csv/${id}-eng.zip`));
    return parseCsv(zip.read(`${id}.csv`).toString('utf8'));
  };
  const page = (id: string) => `https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=${id}01`;
  const make = national('statcan', 'Statistics Canada', 'CAN', 'CAD', page('18100245'));
  const observations: Observation[] = [];
  for (const row of await table('18100245')) {
    const match = STATCAN_FOOD[row.Products.trim()];
    if (match && row.GEO === 'Canada' && `${row.REF_DATE}-01` >= since && Number(row.VALUE) > 0) {
      observations.push(make(match[0], row.Products.trim(), `${row.REF_DATE}-01`, Number(row.VALUE) / match[1]));
    }
  }
  for (const row of await table('18100001')) {
    const fuel = row['Type of fuel'];
    const good = fuel === 'Regular unleaded gasoline at self service filling stations' ? 'petrol'
      : fuel === 'Diesel fuel at self service filling stations' ? 'diesel' : null;
    if (good && row.GEO === 'Canada' && `${row.REF_DATE}-01` >= since && Number(row.VALUE) > 0) {
      observations.push(make(good, fuel, `${row.REF_DATE}-01`, Number(row.VALUE) / 100, page('18100001')));
    }
  }
  return observations;
}

// ---------------------------------------------------------------- United Kingdom

const ONS_ITEMS: Record<string, [GoodId, number]> = {
  'Rice - basmati or jasmine|750 g': ['rice', 0.75],
  'Flour - self-raising|1500 g': ['wheat-flour', 1.5],
  'Sugar - white|1000 g': ['sugar', 1],
  "Milk - cow's (semi-skimmed, fresh)|1136 ml": ['milk', 1.136],
  'Eggs - free-range|12 pack': ['eggs', 1.2],
  'Potatoes - white|1000 g': ['potatoes', 1],
  'Onions|1000 g': ['onions', 1],
  'Tomatoes|1000 g': ['tomatoes', 1],
  'Chicken - whole|1000 g': ['chicken', 1],
  'Beef - minced or diced|1000 g': ['beef', 1],
  'Ultra low sulphur petrol|per litre': ['petrol', 1],
  'Ultra low sulphur diesel|per litre': ['diesel', 1],
};

/** UK Office for National Statistics, data behind its shopping prices comparison tool. */
export async function loadOns(since: string): Promise<Observation[]> {
  const file = await fetchCached('https://github.com/onsdigital/cpi-items-actions/raw/main/datadownload.xlsx');
  const [header, ...rows] = readSheet(file, 'Average price');
  const column = (name: string) => {
    const found = Object.keys(header).find((c) => header[c] === name);
    if (!found) throw new Error(`The ONS file has no ${name} column`);
    return found;
  };
  const [date, item, weight, price] = ['INDEX_DATE', 'ID_DESC', 'WEIGHT_SIZE', 'AVERAGE_PRICE'].map(column);
  const make = national('ons', 'UK Office for National Statistics', 'GBR', 'GBP',
    'https://www.ons.gov.uk/economy/inflationandpriceindices/articles/shoppingpricescomparisontool/latest');
  return rows.flatMap((row) => {
    const match = ONS_ITEMS[`${row[item]}|${row[weight]}`];
    return match && row[date] >= since && Number(row[price]) > 0
      ? [make(match[0], row[item], row[date], Number(row[price]) / match[1])] : [];
  });
}

// ---------------------------------------------------------------- World benchmarks

export interface Benchmark { name: string; month: string; price: number }

/** World Bank "Pink Sheet": monthly crude oil benchmarks. The file moves each year, so find it on the index page. */
export async function loadCrude(): Promise<Benchmark[]> {
  const page = (await fetchCached('https://www.worldbank.org/en/research/commodity-markets')).toString('utf8');
  const link = page.match(/https:\/\/thedocs\.worldbank\.org\/[^"]*CMO-Historical-Data-Monthly\.xlsx/)?.[0];
  if (!link) throw new Error('The World Bank page no longer links the monthly price file');
  const rows = readSheet(await fetchCached(link), 'Monthly Prices');
  const header = rows.find((r) => Object.values(r).includes('Crude oil, Brent'));
  const latest = rows.at(-1)!;
  const month = latest.A?.match(/^(\d{4})M(\d\d)$/);
  if (!header || !month) throw new Error('The World Bank price file changed its layout');
  return ['Brent', 'WTI', 'Dubai'].map((name) => {
    const column = Object.keys(header).find((c) => header[c] === `Crude oil, ${name}`)!;
    return { name, month: `${month[1]}-${month[2]}`, price: Number(latest[column]) };
  });
}
