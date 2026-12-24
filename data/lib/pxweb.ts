import { fetchJson } from './http.ts';
import { readJsonStat, type Figure, type JsonStat2 } from './jsonstat.ts';

/**
 * Asks a PxWeb database (used by many national statistics offices) for some values of each variable, and returns one
 * entry per figure with the code and label of each variable's value. Empty cells are skipped.
 */
export async function pxweb(url: string, selection: Record<string, { filter: 'item' | 'top'; values: string[] }>): Promise<Figure[]> {
  const body = JSON.stringify({
    query: Object.entries(selection).map(([code, s]) => ({ code, selection: s })),
    response: { format: 'json-stat2' },
  });
  return readJsonStat(await fetchJson<JsonStat2>(url, { method: 'POST', body, headers: { 'Content-Type': 'application/json' } }));
}

/** PxWeb writes months as 2026M11. */
export const pxMonth = (time: string) => {
  const m = time.match(/^(\d{4})M(\d\d)$/);
  if (!m) throw new Error(`Not a PxWeb month: ${time}`);
  return `${m[1]}-${m[2]}-01`;
};
