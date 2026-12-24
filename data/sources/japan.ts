import { GOODS } from '../goods.ts';
import { fetchCached, fetchJson } from '../lib/http.ts';
import type { GoodId, Observation } from '../lib/types.ts';
import { unitSize } from '../lib/units.ts';
import { readSheet, type Row } from '../lib/xlsx.ts';

/** Retail prices of main items by city, Retail Price Survey (Trend Survey), Statistics Bureau of Japan. */
const TABLE = 'https://api.e-stat.go.jp/rest/3.0/app/json/getStatsData?lang=J&statsDataId=0003421913&metaGetFlg=N';
/** The bureau's page listing, for each month, the exact product and quantity every price is for. */
const SPECIFICATIONS = 'https://www.stat.go.jp/data/kouri/doukou/3.html';
/** The same table on e-Stat's website, for people to check. */
const PAGE = 'https://www.e-stat.go.jp/en/dbview?sid=0003421913';

/**
 * The bureau's code for each good. Left out because other countries report something cheaper: domestic beef, which is
 * loin (twice the price of the imported cuts), and chicken, which is thigh meat rather than whole birds.
 */
const JAPAN: Record<string, [GoodId, string]> = {
  1001: ['rice', 'Koshihikari rice, Japanese'],
  1002: ['rice', 'Other single-variety rice, Japanese'],
  1071: ['wheat-flour', 'Soft wheat flour'],
  1203: ['beef', 'Imported beef, chuck or round'],
  1303: ['milk', 'Milk, carton'],
  1341: ['eggs', 'White eggs'],
  1412: ['potatoes', 'Potatoes'],
  1417: ['onions', 'Onions'],
  1436: ['tomatoes', 'Tomatoes'],
  1601: ['cooking-oil', 'Rapeseed oil'],
  1632: ['sugar', 'White sugar'],
  3511: ['electricity', 'Monthly household bill'],
  3605: ['natural-gas', 'Monthly household bill, piped gas'],
  7301: ['petrol', 'Regular petrol, attended stations'],
};

const KWH_PER_MJ = 1 / 3.6;

/**
 * How many standard units each price is for, by item code, read from the month's specification sheet. The price table
 * only says "yen", and the bureau changes pack sizes when shops do, so the sizes are never written into this file.
 */
export function readSizes(rows: Row[]): Map<string, number> {
  const sizes = new Map<string, number>();
  for (const row of rows) {
    const known = JAPAN[row.A?.trim()];
    if (!known) continue;
    // The sheet writes figures in full-width characters: "（５ｋｇ入り）" becomes "(5kg入り)".
    const [product, quantity] = [row.C ?? '', row.F ?? ''].map((s) => s.normalize('NFKC').replace(/(\d),(\d)/g, '$1$2').trim());
    // Either the price is per "1kg", or per bag, bottle or pack whose contents ("入り") are given, or per month's use.
    const label = quantity.match(/^[\d.]+(?:kg|g|L|mL)$/)?.[0]
      ?? product.match(/\(([\d.]+(?:kg|g|L|mL|個))入り\)/)?.[1]
      ?? product.match(/(?:^|,)([\d.]+(?:kWh|MJ))$/)?.[1];
    const { unit, density } = GOODS.find((g) => g.id === known[0])!;
    const megajoules = label?.match(/^([\d.]+)MJ$/);
    const size = megajoules ? Number(megajoules[1]) * KWH_PER_MJ : unitSize((label ?? '?').replace('個', ' pcs'), unit, density);
    if (!size) throw new Error(`Japan's specification for item ${row.A} can't be read: "${product}" per "${quantity}"`);
    if (sizes.has(row.A.trim())) throw new Error(`Japan's specification lists item ${row.A} twice`);
    sizes.set(row.A.trim(), size);
  }
  const missing = Object.keys(JAPAN).filter((code) => !sizes.has(code));
  if (missing.length) throw new Error(`Japan's specification no longer lists items ${missing.join(', ')}`);
  return sizes;
}

/** One sheet can cover several months and is named after the last, so a month uses the first sheet not before it. */
export function sheetFor(month: string, html: string): string {
  const wanted = month.replace('-', '');
  const sheets = [...html.matchAll(/href="([^"]*\/zuhyou\/(\d{6})\.xlsx)"/g)].filter((m) => m[2] >= wanted).sort((a, b) => a[2].localeCompare(b[2]));
  if (!sheets.length) throw new Error(`Japan has no specification sheet for ${month}`);
  return new URL(sheets[0][1], SPECIFICATIONS).href;
}

interface Response {
  GET_STATS_DATA: {
    RESULT: { STATUS: number; ERROR_MSG: string };
    STATISTICAL_DATA?: { RESULT_INF: { NEXT_KEY?: number }; DATA_INF: { VALUE: Record<'@cat02' | '@area' | '@time' | '$', string>[] } };
  };
}

/** Prices in the 81 surveyed cities for the newest month. Needs a free e-Stat application ID in ESTAT_APP_ID. */
export async function loadJapan(today: string): Promise<Observation[]> {
  const key = process.env.ESTAT_APP_ID;
  if (!key) throw new Error('ESTAT_APP_ID is not set, so Japan was skipped');
  // Months are written like 2026001111 (November). Prices come out about three weeks after the month ends.
  const from = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 5, 1)).toISOString();
  const since = `${from.slice(0, 4)}00${from.slice(5, 7)}${from.slice(5, 7)}`;
  const items = Object.keys(JAPAN).map((code) => code.padStart(5, '0')).join(',');
  const { GET_STATS_DATA: data } = await fetchJson<Response>(`${TABLE}&cdCat02=${items}&cdTimeFrom=${since}`, {
    secretQuery: `appId=${encodeURIComponent(key)}`,
    // e-Stat reports errors, such as a rejected key, in an ordinary successful answer.
    check: (body) => {
      const { STATUS, ERROR_MSG } = (JSON.parse(body.toString('utf8')) as Response).GET_STATS_DATA.RESULT;
      if (STATUS !== 0) throw new Error(`e-Stat refused the request (${STATUS}): ${ERROR_MSG}`);
    },
  });
  const { RESULT_INF, DATA_INF } = data.STATISTICAL_DATA!;
  if (RESULT_INF.NEXT_KEY) throw new Error('e-Stat split its answer into parts, so some prices are missing');
  const newest = DATA_INF.VALUE.reduce((t, v) => (v['@time'] > t ? v['@time'] : t), '');
  const month = `${newest.slice(0, 4)}-${newest.slice(-2)}`;
  const page = (await fetchCached(SPECIFICATIONS)).toString('utf8');
  const sizes = readSizes(readSheet(await fetchCached(sheetFor(month, page)), '調査品目及び基本銘柄'));

  return DATA_INF.VALUE.flatMap((v) => {
    const price = Number(v.$);
    // "-" means not on sale that month, and "..." that the city isn't surveyed for this item.
    if (v['@time'] !== newest || !(price > 0)) return [];
    const code = String(Number(v['@cat02']));
    const [good, variety] = JAPAN[code];
    return [{
      good, iso3: 'JPN', date: `${month}-01`, price: price / sizes.get(code)!, quoted: price, currency: 'JPY',
      source: 'estat-jp', origin: 'Statistics Bureau of Japan, Retail Price Survey', variety, market: `Municipality ${v['@area']}`, url: PAGE,
    } satisfies Observation];
  });
}
