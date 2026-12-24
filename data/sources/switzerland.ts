import { fetchCached, fetchJson } from '../lib/http.ts';
import type { GoodId, Observation } from '../lib/types.ts';
import { readSheet, type Row } from '../lib/xlsx.ts';

/**
 * Average energy and fuel prices from the consumer price index (LIK), published monthly by the Swiss Federal
 * Statistical Office as table su-d-05.02.91. Terms: open use, the source must be named. Each release is a new file,
 * so the office's asset service is asked for the current one.
 */
const RELEASES = 'https://dam-api.bfs.admin.ch/hub/api/dam/assets?orderNr=su-d-05.02.91&limit=10';
const file = (id: number) => `https://dam-api.bfs.admin.ch/hub/api/dam/assets/${id}/master`;
/** The release's page on the office's website, for people to check. */
export const fsoPage = (id: number) => `https://www.bfs.admin.ch/asset/de/${id}`;

/**
 * Columns by the group they sit under and their heading. Electricity is consumption type II (H2: a four-room flat
 * with an electric cooker using 2,500 kWh a year), Ofgem's typical use and the low end of Eurostat's middle band.
 * Gas is type II, a household using 20,000 kWh a year, inside Eurostat's middle band.
 */
const WANTED: { good: GoodId; group: RegExp; heading: RegExp; unit: string; variety: string }[] = [
  { good: 'petrol', group: /^Treibstoff/, heading: /^Bleifrei 95/, unit: '1 l', variety: 'Unleaded 95 (Bleifrei 95)' },
  { good: 'diesel', group: /^Treibstoff/, heading: /^Diesel/, unit: '1 l', variety: 'Diesel' },
  { good: 'electricity', group: /^Elektrizität/, heading: /^Verbrauchstyp II\s/, unit: '1 kWh', variety: 'Household type H2: 4-room flat, 2,500 kWh a year' },
  { good: 'natural-gas', group: /^Gas/, heading: /^Verbrauchstyp II\s/, unit: '1 kWh', variety: 'Household type II: 20,000 kWh a year' },
];

const fromExcel = (serial: string) => new Date(Date.UTC(1899, 11, 30) + Number(serial) * 86_400_000).toISOString().slice(0, 10);
const columnNumber = (letters: string) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);

/** Reads the sheet of monthly values: group headings, then column headings, then units, then one row per month. */
export function readFsoEnergy(rows: Row[], since: string, url: string): Observation[] {
  const headingRow = rows.findIndex((r) => /^Monat/.test(r.A ?? ''));
  if (headingRow < 1) throw new Error('The Swiss energy price table changed its layout');
  const groups = Object.entries(rows[headingRow - 1]).sort((a, b) => columnNumber(a[0]) - columnNumber(b[0]));
  const groupOf = (column: string) => groups.filter(([c]) => columnNumber(c) <= columnNumber(column)).at(-1)?.[1] ?? '';
  const columns = WANTED.map((w) => {
    const column = Object.keys(rows[headingRow]).find((c) => w.group.test(groupOf(c)) && w.heading.test(rows[headingRow][c].trim()));
    if (!column) throw new Error(`The Swiss energy price table no longer has a column for ${w.good}`);
    if (rows[headingRow + 1][column]?.trim() !== w.unit) throw new Error(`Swiss ${w.good} is no longer priced per ${w.unit}`);
    return { ...w, column };
  });
  const observations: Observation[] = [];
  for (const row of rows.slice(headingRow + 2)) {
    if (!/^\d{5}$/.test(row.A ?? '')) continue;
    const date = fromExcel(row.A);
    if (!date.endsWith('-01')) throw new Error(`Swiss months should fall on the 1st, not ${date}`);
    if (date < since) continue;
    for (const { good, column, variety, unit } of columns) {
      const value = Number(row[column]);
      if (!(value > 0)) continue;
      observations.push({
        good, iso3: 'CHE', date, price: value, quoted: value, unit: unit.replace(/^1 /, ''), currency: 'CHF', source: 'fso-ch',
        origin: 'Swiss Federal Statistical Office', variety, market: 'National average', url,
      });
    }
  }
  return observations;
}

export async function loadSwitzerland(since: string): Promise<Observation[]> {
  const { data } = await fetchJson<{ data: { ids: { damId: number }; bfs: { lifecycleGroup: string; embargo: string } }[] }>(RELEASES);
  const current = data.filter((a) => a.bfs.lifecycleGroup === 'CURRENT').sort((a, b) => b.bfs.embargo.localeCompare(a.bfs.embargo))[0];
  if (!current) throw new Error('The Swiss statistical office lists no current energy price table');
  const id = current.ids.damId;
  return readFsoEnergy(readSheet(await fetchCached(file(id), { maxAgeHours: 168 }), 'Monat - Mois'), since, fsoPage(id));
}
