import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOGUE } from '../catalogue.ts';
import { GOODS } from '../goods.ts';
import type { Figure, SourcePrice } from './analyse.ts';
import { heldBack, usable, type CountryPrice } from './decide.ts';
import { siteData } from './site.ts';
import type { SourceId } from './types.ts';

const series = (market: string, quoted: number, url = 'https://example.org/table'): Figure =>
  ({ market, variety: 'Rice', origin: 'Someone', date: '2026-11-01', quoted, unit: 'KG', quotedIn: null, url, history: [quoted, null, quoted] });
const figure = (source: SourceId, usd: number, figures = [series('National Average', usd * 0.9)]): SourcePrice => ({
  source, origins: ['Someone'], date: '2026-11-01', currency: 'EUR', price: usd * 0.9, usd, low: usd, high: usd, prices: 1,
  varieties: ['Rice'], figures, impliedRate: null, unchangedSince: null,
});
const country = (iso3: string, headline: SourcePrice, extra: Partial<CountryPrice> = {}): CountryPrice =>
  ({ iso3, verdict: 'single-source', spread: null, unusual: false, headline, sources: [headline], ...extra });

test('copies must pass every check to be shown, a government only has to be current', () => {
  const none = new Map<string, number>();
  assert.equal(usable(country('IRL', figure('cso-ie', 1), { unusual: true })), true, 'an unusual official price is still shown');
  assert.equal(usable(country('SOM', figure('fao', 40), { unusual: true })), false);
  assert.equal(heldBack(country('SOM', figure('fao', 40), { unusual: true }), none), 'unusually high or low');
  assert.equal(heldBack(country('SDN', figure('wfp', 9), { unusual: true }), new Map([['SDN', 15]])), 'exchange rate unreliable');
  assert.equal(heldBack(country('KEN', figure('fao', 4), { verdict: 'held', note: 'Nairobi only' }), none), 'checked by hand and wrong: Nairobi only');
  assert.equal(heldBack(country('ESP', { ...figure('mapa-es', 1), date: '2026-01-01' }, { verdict: 'stale' }), none), 'too old, 2026-01');
  assert.equal(heldBack(country('ESP', figure('mapa-es', 1)), none), null);
});

test('every price the site shows names its source, licence and a link to check it', () => {
  const rice = GOODS[0];
  const markets = Array.from({ length: 15 }, (_, i) => series(`Market ${String.fromCharCode(65 + i)}`, 2 + ((i * 7) % 15) / 10, `https://example.org/series/${i}`));
  const kept = figure('fao', 2.2, markets);
  const data = siteData(new Map([[rice, [country('KEN', kept, { sources: [figure('wfp', 2.4), kept], verdict: 'agrees', spread: 1.09 })]]]), new Map(), [], '2026-12-24');
  const [price] = data.prices.rice!;
  assert.equal(price.shown, true);
  assert.equal(price.sources[price.headline].source, 'fao', 'the headline is the figure shown, wherever it sits');
  const shown = price.sources[price.headline];
  assert.equal(shown.figures.length, 12);
  assert.equal(shown.moreFigures, 3);
  const quoted = markets.map((m) => m.quoted);
  for (const end of [Math.min(...quoted), Math.max(...quoted)]) assert.ok(shown.figures.some((f) => f.quoted === end), 'the cheapest and dearest are always listed');
  assert.deepEqual(shown.figures.map((f) => f.market), [...shown.figures.map((f) => f.market)].sort(), 'listed by name');
  assert.equal(price.sources[price.headline].rate, 0.9);
  assert.deepEqual(Object.keys(data.sources).sort(), ['fao', 'wfp']);
  assert.equal(data.countries.KEN, 'Kenya');
  assert.throws(() => siteData(new Map([[rice, [country('KEN', figure('wfp', 2, []))]]]), new Map(), [], '2026-12-24'), /no link/);
  assert.throws(() => siteData(new Map([[rice, [country('KEN', figure('wfp', 2, [series('Nairobi', 2, '')]))]]]), new Map(), [], '2026-12-24'), /no link/);
});

test('every source has a licence, a credit and a page to check it on', () => {
  for (const [id, info] of Object.entries(CATALOGUE)) {
    assert.ok(info.licence && info.credit && info.publisher, id);
    for (const url of [info.home, info.licenceUrl]) assert.match(url, /^https:\/\//, `${id}: ${url}`);
  }
});
