import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import tls from 'node:tls';
import { goodFor, GOODS } from '../goods.ts';
import { independent, judge, nationalPrice, sharesData, withoutEntryErrors, type SourcePrice } from './analyse.ts';
import { isCamp } from './camps.ts';
import { parseCsv } from './csv.ts';
import type { Observation } from './types.ts';
import { perUsd } from './fx.ts';
import { unitSize } from './units.ts';
import { pricecatcherGood } from '../sources/malaysia.ts';
import { pxMonth } from './pxweb.ts';
import { LETS_ENCRYPT } from './certificates.ts';
import { fetchCached } from './http.ts';
import { readSizes, sheetFor } from '../sources/japan.ts';
import { readKnbsTable, readPumpPrices } from '../sources/kenya.ts';
import { readStationPrices } from '../sources/mexico.ts';
import { perKwh, readPriceCap } from '../sources/uk-energy.ts';

test('unit sizes come from the label', () => {
  assert.equal(unitSize('Kg', 'kg'), 1);
  assert.equal(unitSize('100 KG', 'kg'), 100);
  assert.equal(unitSize('900 gms', 'kg'), 0.9);
  assert.equal(unitSize('400 gms', 'kg'), 0.4);
  assert.ok(Math.abs(unitSize('6 lbs', 'kg')! - 2.7216) < 1e-3);
  assert.equal(unitSize('Spanish quintal (46 kg)', 'kg'), 46);
  assert.equal(unitSize('tonne', 'kg'), 1000);
  assert.equal(unitSize('750 ML', 'litre'), 0.75);
  assert.ok(Math.abs(unitSize('Gallon', 'litre')! - 3.7854) < 1e-3);
  assert.equal(unitSize('Dozen', '10 eggs'), 1.2);
  assert.equal(unitSize('30 pcs', '10 eggs'), 3);
  assert.equal(unitSize('1/2 Dozen', '10 eggs'), 0.6);
});

test('units that do not fit the good are refused', () => {
  assert.equal(unitSize('Unit', 'kg'), null);
  assert.equal(unitSize('KG', '10 eggs'), null);
  assert.equal(unitSize('KG', 'litre'), null);
  assert.equal(unitSize('Coro', 'kg'), null);
  assert.equal(unitSize('0 KG', 'kg'), null);
  assert.equal(unitSize('1/0 KG', 'kg'), null);
});

test('oil sold by weight is converted to litres', () => {
  assert.ok(Math.abs(unitSize('KG', 'litre', 0.92)! - 1.087) < 1e-3);
});

test('commodity names go to the right good', () => {
  const expected: Record<string, string | undefined> = {
    'Rice (imported)': 'rice', 'Wheat (flour, first grade)': 'wheat-flour', 'Wheat flour (local)': 'wheat-flour',
    'Wheat (white)': undefined, 'Wheat bread': undefined, 'Maize (feed)': undefined, 'Maize (white)': 'maize', 'Maize (white, flour)': undefined, 'Maize meal': undefined,
    'Wheat (flour, high price)': 'wheat-flour', 'Oil (palm nut)': undefined, 'Oil (vegetable)': 'cooking-oil',
    'Palm oil (refined)': 'cooking-oil', 'Eggplants': undefined, 'Eggs (duck)': undefined, 'Milk (powder)': undefined,
    'Potatoes (sweet)': undefined, 'Meat (beef, canned)': undefined, 'Meat (chicken, whole)': 'chicken',
    'Fuel (petrol-gasoline, parallel market)': undefined, 'Fuel (petrol-gasoline)': 'petrol', 'Fuel (diesel)': 'diesel',
  };
  for (const [name, good] of Object.entries(expected)) assert.equal(goodFor(name)?.id, good, name);
});

test('old currency codes are read the way the sources actually use them', async () => {
  const date = '2026-10-01';
  assert.equal(await perUsd('BYR', date), await perUsd('BYN', date));
  assert.equal(await perUsd('SLL', date), (await perUsd('SLE', date))! * 1000);
});

test('CSV handles quotes, commas and line endings', () => {
  assert.deepEqual([...parseCsv('a,b\r\n"x, ""y""",1\r\nz,\n')], [{ a: 'x, "y"', b: '1' }, { a: 'z', b: '' }]);
});

const seen = (price: number, extra: Partial<Observation> = {}): Observation => ({
  good: 'rice', iso3: 'XXX', date: '2026-11-15', price, quoted: price, currency: 'AAA', source: 'wfp', origin: 'WFP', variety: 'Rice', market: 'M', url: 'https://example.org/wfp', ...extra,
});

test('national price averages the newest month and drops impossible values', () => {
  const result = nationalPrice([seen(10), seen(12), seen(14), seen(1200), seen(99, { date: '2026-10-15' })])!;
  assert.equal(result.price, 12);
  assert.deepEqual([result.low, result.high, result.prices], [10, 14, 3]);
});

test('each series is listed as published, with its recent months', () => {
  const nairobi = (date: string, quoted: number) => seen(quoted / 50, { date, quoted, unit: '50 KG', market: 'Nairobi', url: 'https://example.org/nairobi' });
  const result = nationalPrice([
    nairobi('2026-08-15', 5000), nairobi('2026-10-08', 5100), nairobi('2026-10-29', 5150), nairobi('2026-11-05', 5200), nairobi('2026-11-26', 5250),
    seen(110, { market: 'Mombasa', url: 'https://example.org/mombasa' }),
  ])!;
  assert.deepEqual(result.figures.map((f) => [f.market, f.quoted, f.unit, f.date]), [['Mombasa', 110, null, '2026-11-15'], ['Nairobi', 5250, '50 KG', '2026-11-26']]);
  assert.deepEqual(result.figures[1].history, [null, null, 5000, null, 5150, 5250], 'six months, the last figure of each, a gap where none');
});

test('a published national average is preferred', () => {
  assert.equal(nationalPrice([seen(10), seen(30, { market: 'National Average' })])!.price, 30);
});

const from = (usd: number, origins: string[], date = '2026-11-15'): SourcePrice => ({
  source: 'fao', origins, date, currency: 'USD', price: usd, usd, low: usd, high: usd, prices: 1, varieties: [], figures: [], impliedRate: null, unchangedSince: null,
});

test('datasets full of identical prices are the same data', () => {
  const ministry = [1.11, 2.22, 3.33, 4.44].map((p) => seen(p, { source: 'fao', origin: 'Ministry' }));
  assert.equal(sharesData([seen(1.11), seen(2.22), seen(9)], ministry), true);
  assert.equal(sharesData([seen(1.12), seen(2.25), seen(9)], ministry), false);
  assert.equal(sharesData([seen(1.11, { date: '2026-10-15' })], ministry), false, 'a different month is not the same price');
  assert.equal(judge(GOODS[0], [from(1, ['WFP']), from(1.1, ['Ministry'])], '2026-12-20', true).verdict, 'single-source');
});

test('fuel prices that vary widely between markets are not a pump price', () => {
  const petrol = GOODS.find((g) => g.id === 'petrol')!;
  const streetSellers = { ...from(1.95, ['WFP']), low: 1, high: 3.1 };
  assert.equal(judge(petrol, [streetSellers], '2026-12-20').verdict, 'uneven');
  assert.equal(judge(GOODS[0], [streetSellers], '2026-12-20').verdict, 'single-source');
});

test('agreement only counts between independent collectors', () => {
  const rice = GOODS[0];
  assert.equal(judge(rice, [from(1, ['WFP']), from(1.1, ['WFP'])], '2026-12-20').verdict, 'single-source');
  assert.equal(judge(rice, [from(1, ['WFP']), from(1.1, ['Ministry'])], '2026-12-20').verdict, 'agrees');
  assert.equal(judge(rice, [from(1, ['WFP']), from(2, ['Ministry'])], '2026-12-20').verdict, 'disputed');
  assert.equal(judge(rice, [from(1, ['WFP'], '2026-01-01')], '2026-12-20').verdict, 'stale');
  assert.equal(independent(from(1, ['WFP']), from(1, ['Ministry'])), false, 'identical figures share one original');
  assert.equal(independent(from(1.63, ['National Statistics Office of Mongolia']), from(1.17, ['National Statistical Office of Mongolia'])), false,
    'one office, spelt two ways, is one collector');
});

test('a copy that keeps the figure but changes the quantity is the same data', () => {
  // WFP's Bolivian potatoes: the statistics office's price per arroba (11.5 kg), relabelled as per kg.
  const office = [seen(63.71 / 11.5, { quoted: 63.71, source: 'fao', origin: 'INE' }), seen(84.28 / 11.5, { quoted: 84.28, source: 'fao', origin: 'INE' })];
  assert.equal(sharesData([seen(63.71), seen(84.28)], office), true);
  assert.equal(sharesData([seen(500), seen(700)], [seen(500 / 2.72, { quoted: 500 }), seen(700 / 2.72, { quoted: 700 })]), false,
    'round figures for different quantities can match by chance');
});

test('prices repeated for four months count from when they last changed', () => {
  const months = ['2026-06-15', '2026-07-15', '2026-08-15', '2026-09-15', '2026-10-15', '2026-11-15'];
  const repeated = nationalPrice(months.map((date) => seen(600, { date, market: 'Nairobi' })))!;
  assert.equal(repeated.unchangedSince, '2026-06-01');
  assert.equal(judge(GOODS[0], [{ ...repeated, usd: 4.6 }], '2026-12-20').verdict, 'stale');
  const moving = nationalPrice(months.map((date, i) => seen(i === 4 ? 605 : 600, { date, market: 'Nairobi' })))!;
  assert.equal(moving.unchangedSince, null, 'one change in the last four months is enough');
  const petrol = GOODS.find((g) => g.id === 'petrol')!;
  assert.equal(judge(petrol, [{ ...repeated, usd: 1 }], '2026-12-20').verdict, 'single-source', 'fixed fuel prices are normal');
});

test('a statistics office settles a disagreement with WFP', () => {
  const rice = GOODS[0];
  const result = judge(rice, [from(0.82, ['National Institute of Statistics']), { ...from(0.5, ['WFP']), source: 'wfp' }], '2026-12-20');
  assert.equal(result.verdict, 'settled');
  assert.equal(result.headline.usd, 0.82);
  assert.equal(judge(rice, [from(0.98, ['FEWS NET']), { ...from(0.61, ['WFP']), source: 'wfp' }], '2026-12-20').verdict, 'disputed');
  assert.equal(judge(rice, [from(0.82, ['National Institute of Statistics']), { ...from(0.35, ['WFP']), source: 'wfp' }], '2026-12-20').verdict, 'disputed',
    'more than twice apart is probably a different product');
  const petrol = GOODS.find((g) => g.id === 'petrol')!;
  const bulletin = { ...from(1.81, ['National ministries via European Commission'], '2026-12-21'), source: 'eu-oil' as const };
  const office = { ...from(2.19, ['Central Statistics Office, Ireland']), source: 'cso-ie' as const };
  const both = judge(petrol, [bulletin, office], '2026-12-24');
  assert.equal(both.verdict, 'disputed', 'two governments disagreeing is shown as a disagreement');
  assert.equal(both.headline, bulletin, 'and the preferred figure stays the one shown');
});

test('refugee camp markets are recognised, towns with similar names are not', () => {
  for (const market of ['Mahama (Camp)', 'Dzaleka (inside Camp)', 'Camp Mbera', 'Rhino Camp (refugee settlement)', 'IFO (Daadab)', 'Kakuma 3', 'Kalobeyei Settlement']) {
    assert.equal(isCamp(market), true, market);
  }
  assert.equal(isCamp('Smara', 'Tindouf'), true);
  for (const market of ['Camp-Perrin', 'Faridpur Sadar', 'Dadaab town', 'Nairobi']) assert.equal(isCamp(market), false, market);
});

test('Malaysian PriceCatcher items go to the right good', () => {
  const expected: Record<string, string | undefined> = {
    'BERAS CAP FAIZA EMAS (SST5%)': 'rice', 'BERAS SUPER CAP RAMBUTAN 5% (IMPORT)': 'rice',
    'BERAS PULUT THAILAND (BIASA) PELBAGAI JENAMA': undefined, 'BERAS BASMATHI - FAIZA (KASHMIR)': undefined,
    'MINYAK MASAK TULEN CAP BURUH': 'cooking-oil', 'MINYAK MASAK PAKET (PELBAGAI JENAMA)': undefined,
    'SUSU SEGAR DUTCH LADY': 'milk', 'SUSU SEGAR KURMA FARM FRESH': undefined, 'SUSU TEPUNG SEGERA EVERYDAY': undefined,
    'TELUR AYAM GRED B': 'eggs', 'KACANG SOYA (IMPORT)': undefined, 'KACANG MERAH (IMPORT)': 'beans', 'KACANG PANJANG': undefined,
    'DAGING LEMBU TEMPATAN (BAHAGIAN 1 DAGING PAHA (KECUALI BATANG PINANG - TENDERLOIN)': 'beef',
    'DAGING KERBAU IMPORT (INDIA) (BLOCK)': undefined, 'AYAM BERSIH - STANDARD': 'chicken',
    'TEPUNG GANDUM NGP (BERBUNGKUS, CAP SAUH)': undefined, 'TOMATO': 'tomatoes', 'TOMATO CERI': undefined,
  };
  for (const [name, good] of Object.entries(expected)) assert.equal(pricecatcherGood(name), good, name);
  assert.equal(unitSize('30 biji', '10 eggs'), 3);
  assert.ok(Math.abs(unitSize('5 kg', 'litre', 0.92)! - 5.4348) < 1e-3);
});

test('PxWeb months are read as the first of the month', () => {
  assert.equal(pxMonth('2026M11'), '2026-11-01');
  assert.throws(() => pxMonth('2026Q4'));
});

// An excerpt of Ofgem's page as published in December 2026.
const OFGEM = `<h3>Average electricity and gas unit prices and standing charges by Direct Debit</h3> <div class="table-container"><table> <thead> <tr> <th>&nbsp;</th> <th> <p>Energy price cap per unit and standing charge&nbsp;</p> <p>1 October to 31 December 2026</p> </th> <th> <p>Energy price cap per unit and standing charge &nbsp;</p> <p>1 January to 31 March 2027&nbsp;</p> </th> </tr> </thead> <tbody> <tr> <th>Electricity &nbsp;</th> <td> <p>26.32 pence per kWh&nbsp;</p> <p>54.83&nbsp;pence daily standing charge&nbsp;</p> </td> <td> <p>32.69&nbsp;pence per kWh&nbsp;</p> <p>54.77&nbsp;pence daily standing charge&nbsp;</p> </td> </tr> <tr> <th>Gas &nbsp;</th> <td> <p>7.97&nbsp;pence per kWh&nbsp;</p> <p>29.68&nbsp;pence daily standing charge&nbsp;</p> </td> <td> <p>10.96&nbsp;pence per kWh&nbsp;</p> <p>29.65&nbsp;pence daily standing charge&nbsp;</p> </td> </tr> </tbody> </table></div>`;

test("Ofgem's price cap table is read, and gives Ofgem's own typical bill", () => {
  const [now, next] = readPriceCap(OFGEM);
  assert.equal(now.from, '2026-10-01');
  assert.equal(next.from, '2027-01-01');
  assert.deepEqual(now.electricity, { perKwh: 26.32, perDay: 54.83 });
  const bill = perKwh('electricity', now.electricity) * 2500 + perKwh('natural-gas', now.gas) * 9500;
  // Ofgem's typical Direct Debit bill for October to December 2026 is £1,723; its rates are rounded to two decimals.
  assert.ok(Math.abs(bill - 1723) < 1, `bill ${bill}`);
  assert.throws(() => readPriceCap('<p>moved</p>'));
});

test('Mexican station prices are read per station and fuel, and entry errors dropped', () => {
  const xml = `<places><place place_id="1"><gas_price type="regular">23.5</gas_price><gas_price type="premium">27.9</gas_price><gas_price type="diesel">26.9</gas_price></place>
    <place place_id="2"><gas_price type="regular">23.9</gas_price></place><place place_id="3"><gas_price type="regular">239</gas_price></place><place place_id="4"><gas_price type="regular">23.7</gas_price></place></places>`;
  const read = readStationPrices(xml, '2026-12-20');
  assert.deepEqual(read.map((o) => `${o.good} ${o.price}`), ['petrol 23.5', 'diesel 26.9', 'petrol 23.9', 'petrol 239', 'petrol 23.7']);
  assert.deepEqual(withoutEntryErrors(read).map((o) => o.price), [23.5, 26.9, 23.9, 23.7]);
});

test("Kenya's printed price table is read, and rows that don't add up are refused", () => {
  // Lines from the November 2026 release.
  const lines = ['Sugar 1 Kg 182.37 163.84 162.74 -0.7 -10.8', 'Wheat Flour-White 2 Kg 171.30 184.88 187.22 1.3 9.3', 'Fresh packeted cow milk 500 Millilitre 56.13 64.13 69.00 7.6 22.9',
    'Electricity 200 kWh 5,676.22 5,529.66 5,630.56 1.8 -0.8', 'Electricity 50 kWh 1,293.82 1,257.18 1,282.41 2.0 -0.9', 'House rent - single room 1 Month 4,192.66 4,238.37 4,242.11 0.1 1.2'];
  assert.deepEqual(readKnbsTable(lines, '2026-11', 'https://example.org/release.pdf').map((o) => `${o.good} ${o.price.toFixed(2)}`), ['sugar 162.74', 'wheat-flour 93.61', 'milk 138.00', 'electricity 28.15']);
  assert.throws(() => readKnbsTable(['Sugar 1 Kg 118.86 125.81 162.74 -3.3 2.3'], '2026-11', 'https://example.org/release.pdf'), /does not add up/);
});

test("Kenya's pump prices use the period in force", () => {
  const row = (...cells: string[]) => `<tr>${cells.map((c) => `<td class="x">${c} </td>`).join('')}</tr>`;
  const head = '<tr><th>From</th><th>To</th><th>Town</th><th>Super (PMS)</th><th>Diesel (AGO)</th><th>Kerosene (IK)</th></tr>';
  const html = head + row('15-12-2026', '14-01-2027', 'Nairobi', '223.96', '224.76', '195.24') + row('15-11-2026', '14-12-2026', 'Nairobi', '226.96', '227.76', '219.87');
  assert.deepEqual(readPumpPrices(html, '2026-12-21').map((o) => `${o.date} ${o.good} ${o.price}`), ['2026-12-15 petrol 223.96', '2026-12-15 diesel 224.76']);
  assert.deepEqual(readPumpPrices(html, '2026-12-14').map((o) => o.price), [226.96, 227.76]);
  assert.throws(() => readPumpPrices('<table></table>', '2026-12-21'));
});

test('supplied certificates lead to a root Node already trusts', () => {
  const [ye1, ye2, rootYe] = LETS_ENCRYPT.map((pem) => new X509Certificate(pem));
  assert.ok(ye1.verify(rootYe.publicKey) && ye2.verify(rootYe.publicKey));
  assert.ok(tls.rootCertificates.map((pem) => new X509Certificate(pem)).some((root) => root.subject === rootYe.issuer && rootYe.verify(root.publicKey)));
});

test("Japan's pack sizes are read from the bureau's specification", () => {
  // Rows from the November 2026 sheet, with the full-width characters it uses.
  const sheet = [
    ['1001', '国内産，精米，単一原料米（産地，品種及び産年が同一のもの），袋入り（５ｋｇ入り），「コシヒカリ」', '１袋'], ['1002', '国内産，精米，袋入り（５ｋｇ入り），コシヒカリを除く', '１袋'],
    ['1071', '薄力粉，袋入り（１ｋｇ入り），「日清フラワー　チャック付」', '１袋'], ['1201', '国産品，ロース', '１００ｇ'], ['1203', '輸入品，チルド（冷蔵），肩ロース又はもも', '１００ｇ'],
    ['1303', '紙パック入り（１，０００ｍＬ入り）', '１本'], ['1341', '白色卵，パック詰（１０個入り），サイズ混合，〔卵重〕「ＭＳ５２ｇ～ＬＬ７６ｇ未満」', '１パック'],
    ['1412', '', '１ｋｇ'], ['1417', '赤たまねぎを除く', '１ｋｇ'], ['1436', 'ミニトマト（プチトマト）を除く', '１ｋｇ'], ['1601', 'キャノーラ（なたね）油，プラスチック容器入り（９００ｇ入り）', '１本'],
    ['1632', '上白，袋入り（１ｋｇ入り）', '１袋'], ['3511', '従量電灯，アンペア制（契約電流５０アンペア）又は最低料金制，４０２ｋＷｈ', '１か月'], ['3605', '一般家庭用，1465.12MJ', '１か月'],
    ['7301', 'レギュラーガソリン，セルフサービス式を除く', '１Ｌ'],
  ].map(([A, C, F]) => ({ A, C, F }));
  const sizes = Object.fromEntries([...readSizes(sheet)].map(([code, size]) => [code, Number(size.toFixed(3))]));
  assert.deepEqual(sizes, { 1001: 5, 1002: 5, 1071: 1, 1203: 0.1, 1303: 1, 1341: 1, 1412: 1, 1417: 1, 1436: 1, 1601: 0.978, 1632: 1, 3511: 402, 3605: 406.978, 7301: 1 });
  const changed = (F: string, C: string) => sheet.map((r) => (r.A === '1601' ? { ...r, C, F } : r));
  assert.equal(readSizes(changed('１本', 'なたね油（９２０ｇ入り）')).get('1601'), 1);
  assert.throws(() => readSizes(changed('１本', 'なたね油')), /1601/);
  assert.throws(() => readSizes(sheet.slice(1)), /no longer lists items 1001/);
});

test('each Japanese month uses the specification sheet that covers it', () => {
  const html = ['202609', '202612', '202611'].map((m) => `<a href="/data/kouri/doukou/zuhyou/${m}.xlsx">`).join('');
  assert.match(sheetFor('2026-10', html), /^https:\/\/www\.stat\.go\.jp\/.*202611\.xlsx$/);
  assert.match(sheetFor('2026-12', html), /202612/);
  assert.throws(() => sheetFor('2027-01', html));
});

test('keys are sent but never shown in errors, and refused answers are not kept', async () => {
  let asked = '';
  const server = createServer((request, response) => { asked = request.url!; response.statusCode = request.url!.startsWith('/no') ? 403 : 200; response.end('refused'); });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  try {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await assert.rejects(fetchCached(`${base}/no?a=1`, { secretQuery: 'appId=hidden' }), (e: Error) => /403/.test(e.message) && !e.message.includes('hidden'));
    assert.equal(asked, '/no?a=1&appId=hidden');
    const refuse = { check: () => { throw new Error('bad key'); } };
    await assert.rejects(fetchCached(`${base}/yes?a=1`, refuse), /bad key/);
    asked = '';
    await assert.rejects(fetchCached(`${base}/yes?a=1`, refuse), /bad key/);
    assert.equal(asked, '/yes?a=1');
  } finally { server.close(); }
});

test('server errors and dropped connections are tried again, refusals are not', async () => {
  const asked = new Map<string, number>();
  const server = createServer((request, response) => {
    const n = (asked.get(request.url!) ?? 0) + 1;
    asked.set(request.url!, n);
    if (request.url === '/dropped' && n < 3) return request.socket.destroy();
    response.statusCode = request.url === '/down' ? 503 : request.url === '/gone' ? 404 : request.url === '/flaky' && n < 3 ? 500 : 200;
    response.end('fine');
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  // The check shows what arrived and refuses it, so nothing from this test is kept in the cache.
  const options = { retryDelayMs: 1, check: (data: Buffer) => { throw new Error(`got ${data}`); } };
  try {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await assert.rejects(fetchCached(`${base}/flaky`, options), /got fine/);
    await assert.rejects(fetchCached(`${base}/dropped`, options), /got fine/);
    await assert.rejects(fetchCached(`${base}/down`, options), /answered 503/);
    await assert.rejects(fetchCached(`${base}/gone`, options), /answered 404/);
    assert.deepEqual(Object.fromEntries(asked), { '/flaky': 3, '/dropped': 3, '/down': 3, '/gone': 1 });
  } finally { server.closeAllConnections(); server.close(); }
});
