import { fetchCached } from '../lib/http.ts';
import type { GoodId, Observation } from '../lib/types.ts';

/**
 * INSEE's monthly average retail prices in metropolitan France, by series number (idbank).
 * Beef is left out: INSEE's only current beef series are steak cuts (T-bone, fillet, sirloin, rump, flank), which cost
 * two to three times the minced or ground beef other countries report, and its minced beef series has stopped.
 * Rice, flour, sugar, milk, eggs and chicken series have stopped too.
 */
const SERIES: Record<string, [GoodId, string]> = {
  '000641429': ['tomatoes', 'Tomatoes'],
  '000641427': ['onions', 'Onions'],
  '000641360': ['potatoes', 'Ware potatoes'],
  '000849411': ['petrol', 'Unleaded petrol, octane 95'],
  '000442588': ['diesel', 'Diesel'],
};

const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

/** INSEE, the French statistics office (Licence Ouverte 2.0: free reuse, crediting "Source: Insee"). */
export async function loadFrance(): Promise<Observation[]> {
  const url = `https://api.insee.fr/series/BDM/data/SERIES_BDM/${Object.keys(SERIES).join('+')}?lastNObservations=8`;
  const xml = (await fetchCached(url)).toString('utf8');
  const observations: Observation[] = [];
  for (const [, head, body] of xml.matchAll(/<Series ([^>]*)>(.*?)<\/Series>/gs)) {
    const idbank = attribute(` ${head}`, 'IDBANK')!;
    const known = SERIES[idbank];
    if (!known) continue;
    if (attribute(` ${head}`, 'UNIT_MEASURE') !== 'EUROS' || attribute(` ${head}`, 'UNIT_MULT') !== '0' || !/\(1 (kg|litre)\)$/.test(attribute(` ${head}`, 'TITLE_EN') ?? '')) {
      throw new Error(`INSEE series ${idbank} is no longer in euros per kg or litre`);
    }
    for (const [obs] of body.matchAll(/<Obs [^>]*>/g)) {
      const month = attribute(obs, 'TIME_PERIOD');
      const price = Number(attribute(obs, 'OBS_VALUE'));
      if (!month || !/^\d{4}-\d\d$/.test(month) || !(price > 0)) continue;
      observations.push({
        good: known[0], iso3: 'FRA', date: `${month}-01`, price, quoted: price, currency: 'EUR',
        source: 'insee', origin: 'INSEE (French statistics office)', variety: known[1], market: 'National average',
        url: `https://www.insee.fr/en/statistiques/serie/${idbank}`,
      });
    }
  }
  const missing = Object.keys(SERIES).filter((id) => !xml.includes(`IDBANK="${id}"`));
  if (missing.length) throw new Error(`INSEE did not return series ${missing.join(', ')}`);
  return observations;
}
