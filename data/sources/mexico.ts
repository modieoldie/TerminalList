import { withoutEntryErrors } from '../lib/analyse.ts';
import { fetchCached } from '../lib/http.ts';
import type { GoodId, Observation } from '../lib/types.ts';

/** The prices each station reports to the regulator, as currently posted. The file has no dates. */
const FEED = 'https://publicacionexterna.azurewebsites.net/publicaciones/prices';

/** Regular petrol (87 octane, "Magna") and diesel. Premium is left out, as in other countries. */
const TYPES: Record<string, [GoodId, string]> = { regular: ['petrol', 'Regular petrol (87 octane)'], diesel: ['diesel', 'Diesel'] };

/** One price per station and fuel, from the regulator's XML. */
export function readStationPrices(xml: string, date: string): Observation[] {
  const observations: Observation[] = [];
  for (const [, id, body] of xml.matchAll(/<place place_id="(\d+)">(.*?)<\/place>/gs)) {
    for (const [, type, value] of body.matchAll(/<gas_price type="(\w+)">([^<]*)<\/gas_price>/g)) {
      const known = TYPES[type];
      const price = Number(value);
      if (!known || !(price > 0)) continue;
      observations.push({
        good: known[0], iso3: 'MEX', date, price, quoted: price, currency: 'MXN',
        source: 'cne-mx', origin: 'Comisión Nacional de Energía (energy regulator)', variety: known[1], market: `Station ${id}`, url: FEED,
      });
    }
  }
  return observations;
}

/**
 * Pump prices every Mexican service station reports to the Comisión Nacional de Energía. The same data is published on
 * datos.gob.mx under CC BY 4.0; this live feed states no licence of its own.
 */
export async function loadMexicoFuel(today: string): Promise<Observation[]> {
  const observations = readStationPrices((await fetchCached(FEED, { timeoutMs: 120_000 })).toString('utf8'), today);
  if (observations.length < 1000) throw new Error(`The Mexican station feed listed only ${observations.length} prices`);
  return withoutEntryErrors(observations);
}
