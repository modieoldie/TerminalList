import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readJsonStat, type JsonStat2 } from '../lib/jsonstat.ts';
import { readAnpWeekly } from './brazil.ts';
import { CZECHIA, readCzechTable } from './czechia.ts';
import { IRELAND, readCpm12 } from './ireland.ts';
import { MONGOLIA, readMongolia } from './mongolia.ts';
import { readMbieWeekly } from './newzealand.ts';
import { readSingapore, SINGAPORE } from './singapore.ts';
import { readStatsSa, SOUTH_AFRICA } from './southafrica.ts';
import { newestReport, readPanel, SPAIN } from './spain.ts';
import { readFsoEnergy } from './switzerland.ts';
import type { Row } from '../lib/xlsx.ts';

test('JSON-stat cells are read whichever way categories and values are listed', () => {
  const listed: JsonStat2 = {
    id: ['a', 'b'], size: [2, 2], value: [1, null, 3, 4],
    dimension: { a: { category: { index: ['x', 'y'], label: { x: 'Ex' } } }, b: { category: { index: { p: 0, q: 1 } } } },
  };
  assert.deepEqual(readJsonStat(listed).map((f) => `${f.labels.a}/${f.codes.b}=${f.value}`), ['Ex/p=1', 'y/p=3', 'y/q=4']);
  assert.deepEqual(readJsonStat({ ...listed, value: { 3: 4 } }).map((f) => f.value), [4], 'sparse values');
  assert.throws(() => readJsonStat({ ...listed, size: [3, 2] }), /lists 2 categories but its size is 3/);
});

test("Ireland's average prices are read per item's own pack size", () => {
  const names = Object.keys(IRELAND);
  const table = (unit = 'Euro'): JsonStat2 => ({
    id: ['STATISTIC', 'TLIST(M1)', 'C02363V03422'], size: [1, 2, names.length + 1],
    dimension: {
      STATISTIC: { category: { index: ['CPM12'], unit: { CPM12: { label: unit } } } },
      'TLIST(M1)': { category: { index: ['202610', '202611'] } },
      C02363V03422: { category: { index: [...names.map((_, i) => String(i)), 'x'], label: Object.fromEntries([...names, 'Cinema fee'].map((n, i) => [i === names.length ? 'x' : String(i), n])) } },
    },
    value: Array.from({ length: 2 * (names.length + 1) }, (_, i) => i + 1),
  });
  const read = readCpm12(table(), '2026-11-01');
  assert.equal(read.length, names.length, 'October and the cinema are left out');
  const chicken = read.find((o) => o.good === 'chicken')!;
  assert.equal(chicken.price, chicken.quoted / 1.6);
  assert.equal(read.find((o) => o.good === 'eggs')!.price, read.find((o) => o.good === 'eggs')!.quoted / 0.6, 'half a dozen is 0.6 of 10 eggs');
  assert.equal(chicken.url, 'https://data.cso.ie/table/CPM12');
  assert.throws(() => readCpm12(table('Sterling'), '2026-11-01'), /changed its layout/);
});

test('Czech prices take their size from the item name, and missing items stop the source', () => {
  const codes = Object.keys(CZECHIA);
  const label = (code: string) => (CZECHIA[code][0] === 'eggs' ? 'Vejce [10 ks]' : CZECHIA[code][0] === 'milk' || CZECHIA[code][0] === 'cooking-oil' ? 'X [1 l]' : 'X [1 kg]');
  const table = (items: string[]): JsonStat2 => ({
    id: ['IndicatorType', 'Uz0', 'CENREP4', 'CasM'], size: [1, 1, items.length, 1],
    dimension: {
      IndicatorType: { category: { index: { 6137: 0 }, unit: { 6137: { symbol: 'Kč' } } } },
      Uz0: { category: { index: { CZ: 0 } } },
      CENREP4: { category: { index: Object.fromEntries(items.map((c, i) => [c, i])), label: Object.fromEntries(items.map((c) => [c, label(c)])) } },
      CasM: { category: { index: { '2026-11': 0 } } },
    },
    value: items.map(() => 42),
  });
  const read = readCzechTable(table(codes), '2026-06-01');
  assert.equal(read.length, codes.length);
  assert.equal(read.find((o) => o.good === 'eggs')!.price, 42, 'ten eggs is one standard unit');
  assert.ok(read.every((o) => o.iso3 === 'CZE' && o.currency === 'CZK' && o.url.startsWith('https://data.csu.gov.cz/')));
  assert.throws(() => readCzechTable(table(codes.slice(1)), '2026-06-01'), /no longer lists items 01111001/);
});

test("Spain's prices are spending divided by the amount bought, month by month", () => {
  const months = 'OCTUBRE 25 NOVIEMBRE 25 DICIEMBRE 25 ENERO 26 FEBRERO 26 MARZO 26 ABRIL 26 MAYO 26 JUNIO 26 JULIO 26 AGOSTO 26 SEPTIEMBRE 26 OCTUBRE 26';
  const row = (name: string, figure: string) => `${name} ${Array(13).fill(figure).join(' ')}`;
  const page = (unit: string, figure: string) => ['CONSUMO ALIMENTARIO EN EL HOGAR', unit, months, ...Object.keys(SPAIN).map((n) => row(n, figure)), row('CARNE CONEJO', figure)];
  const read = readPanel([page('Miles de kg o litros', '1.000,00'), page('Miles de €', '2.500,50')], 'https://www.mapa.gob.es/report.pdf');
  assert.equal(read.length, Object.keys(SPAIN).length * 13);
  assert.deepEqual([...new Set(read.map((o) => o.price))], [2.5005]);
  assert.equal(read.at(-1)!.date, '2026-10-01');
  assert.throws(() => readPanel([page('Miles de kg o litros', '1.000,00')], 'x'), /in both tables/);
  const listing = '<a href="/es/dam/jcr:1/mes-a-mes-alimentacion-septiembre-2026.pdf"></a><a href="/es/dam/jcr:2/mes-a-mes-alimentacion-octube-2026.abc.pdf"></a>';
  assert.deepEqual(newestReport(listing), { url: 'https://www.mapa.gob.es/es/dam/jcr:2/mes-a-mes-alimentacion-octube-2026.abc.pdf', month: '2026-10' });
});

test("Brazil's newest survey week is used for petrol and S10 diesel", () => {
  const header = { A: 'DATA INICIAL', B: 'DATA FINAL', C: 'PRODUTO', D: 'NÚMERO DE POSTOS PESQUISADOS', E: 'UNIDADE DE MEDIDA', F: 'PREÇO MÉDIO REVENDA' };
  const week = (end: number, product: string, price: string, unit = 'R$/l') => ({ A: String(end - 6), B: String(end), C: product, D: '4289', E: unit, F: price });
  const rows = [{ A: 'ANP' }, header, week(46368, 'GASOLINA COMUM', '6.40'), week(46375, 'GASOLINA COMUM', '6.45'), week(46375, 'OLEO DIESEL S10', '7.05'), week(46375, 'GLP', '116', 'R$/13kg')];
  assert.deepEqual(readAnpWeekly(rows).map((o) => `${o.good} ${o.date} ${o.price}`), ['petrol 2026-12-19 6.45', 'diesel 2026-12-19 7.05']);
  assert.throws(() => readAnpWeekly([header, week(46375, 'GASOLINA COMUM', '6.45', 'R$/m³')]), /reais per litre/);
});

test("Mongolia's provinces count as markets, and a renumbered item list is noticed", () => {
  const figure = (item: string, name: string, value: number) => ({
    codes: { 'Бүс': '511', 'Бараа, үйлчилгээ': item, 'Сар': '0' }, labels: { 'Бүс': 'Ulaanbaatar city', 'Бараа, үйлчилгээ': `        ${name}`, 'Сар': '2026-11' }, value,
  });
  const [egg] = readMongolia([figure('14', 'Egg, pieces, дотоодын', 700)]);
  assert.equal(egg.price, 7000, 'one egg is a tenth of the standard ten');
  assert.equal(egg.market, 'Ulaanbaatar city');
  assert.equal(egg.date, '2026-11-01');
  assert.throws(() => readMongolia([figure('14', 'Matches, 10 box', 700)]), /now "Matches/);
  assert.equal(Object.keys(MONGOLIA).length, new Set(Object.values(MONGOLIA).map(([good]) => good)).size, 'one item per good');
});

test('Singapore: each item in its own unit, months like 2026Nov, "na" skipped', () => {
  const records = Object.keys(SINGAPORE).map((name, i) => ({ _id: i, DataSeries: name, '2026Nov': name.startsWith('Premium Thai Rice') ? '14.58' : '2', '2026Oct': 'na', '2025Dec': '9' }));
  records.push({ _id: 99, DataSeries: 'Small Onions (Per Kilogram)', '2026Nov': '5.75', '2026Oct': '5.72', '2025Dec': '5' });
  const found = readSingapore(records, '2026-06-01');
  assert.equal(found.length, Object.keys(SINGAPORE).length, 'one price per item: October is "na", December 2025 is too old, onions are not used');
  const rice = found.find((o) => o.good === 'rice')!;
  assert.deepEqual([rice.date, rice.quoted, rice.unit, rice.price, rice.currency], ['2026-11-01', 14.58, '5 Kilogram', 2.916, 'SGD']);
  assert.ok(Math.abs(found.find((o) => o.good === 'cooking-oil')!.price - 0.92) < 1e-9, '2 kg of oil is 2.17 litres');
  assert.throws(() => readSingapore(records.slice(1), '2026-06-01'), /no longer lists Premium Thai Rice/);
});

test('Switzerland: columns found by group and heading, units checked, Excel months read', () => {
  const rows: Row[] = [
    { A: 'Durchschnittspreise Energie' },
    { B: 'Gas', E: 'Elektrizität / Electricité', H: 'Treibstoff / Carburants' },
    { A: 'Monat / Mois', B: 'Verbrauchstyp I  \r\nType I', C: 'Verbrauchstyp II  \r\nType II', E: 'Verbrauchstyp I  \r\nType I', F: 'Verbrauchstyp II  \r\nType II', H: 'Bleifrei 95 / sans plomb 95', I: 'Diesel' },
    { B: '1 kWh', C: '1 kWh', E: '1 kWh', F: '1 kWh', H: '1 l', I: '1 l' },
    { A: '46296', C: '0.149', F: '0.3245', H: '2.12', I: '2.41' },
    { A: '46327', C: '0.1491', F: '0.3245', H: '2', I: '2.34' },
    { A: '46357' },
  ];
  const found = readFsoEnergy(rows, '2026-11-01', 'https://www.bfs.admin.ch/asset/de/1');
  assert.deepEqual(found.map((o) => [o.good, o.date, o.price]), [['petrol', '2026-11-01', 2], ['diesel', '2026-11-01', 2.34], ['electricity', '2026-11-01', 0.3245], ['natural-gas', '2026-11-01', 0.1491]]);
  assert.throws(() => readFsoEnergy([...rows.slice(0, 3), { ...rows[3], I: '100 l' }, ...rows.slice(4)], '2026-11-01', ''), /no longer priced per 1 l/);
});

test('New Zealand: the board price, in cents, for regular petrol and diesel, the last week of each month', () => {
  const csv = [
    '"Week","Date","Fuel","Variable","Value","Unit","Status"',
    '"2026w47",2026-11-20,"Regular Petrol","Board price",298,"NZD c/L","Final"',
    '"2026w48",2026-11-27,"Regular Petrol","Board price",299,"NZD c/L","Final"',
    '"2026w49",2026-12-04,"Regular Petrol","Board price",297.1,"NZD c/L","Provisional"',
    '"2026w50",2026-12-11,"Regular Petrol","Board price",295.03,"NZD c/L","Provisional"',
    '"2026w50",2026-12-11,"Regular Petrol","Adjusted retail price",291.62,"NZD c/L","Provisional"',
    '"2026w50",2026-12-11,"Premium Petrol 95R","Board price",314.38,"NZD c/L","Provisional"',
    '"2026w50",2026-12-11,"Diesel","Board price",272.51,"NZD c/L","Final"',
    '"2026w50",2026-12-11,"NA","Dubai crude price",84,"USD/bbl","Provisional"',
  ].join('\n');
  const found = readMbieWeekly(csv, '2026-11-01');
  assert.deepEqual(found.map((o) => [o.good, o.date, o.price]), [['petrol', '2026-11-27', 2.99], ['petrol', '2026-12-11', 2.9503], ['diesel', '2026-12-11', 2.7251]]);
  assert.deepEqual([found[1].quoted, found[1].quotedIn, found[1].unit, found[1].variety], [295.03, 'NZ cents', 'litre', 'Regular petrol (91), board price (provisional)']);
  assert.throws(() => readMbieWeekly(csv.replace(/"Diesel"/g, '"Kerosene"'), '2026-12-01'), /no recent diesel/);
});

test('South Africa: each item in its stated pack, months like M202611, names matched whatever their case', () => {
  const heading = { C: 'Old code', E: 'H03', F: 'H04', J: 'H08', X: 'M202610', Y: 'M202611' };
  const rows = [heading, ...SOUTH_AFRICA.map((w, i) => ({ E: String(i), F: w.item.toUpperCase(), J: w.pack, X: '10', Y: w.good === 'rice' ? '28.23' : '20' }))];
  rows.push({ E: '99', F: 'White Rice', J: '2 Kilogram', X: '38', Y: '39.96' });
  const found = readStatsSa(rows, '2026-11-01', 'https://www.statssa.gov.za/file.zip');
  assert.equal(found.length, SOUTH_AFRICA.length, 'November only, one pack per item');
  const rice = found.find((o) => o.good === 'rice')!;
  assert.deepEqual([rice.date, rice.quoted, rice.unit, rice.price, rice.currency], ['2026-11-01', 28.23, '1 Kilogram', 28.23, 'ZAR']);
  assert.ok(Math.abs(found.find((o) => o.good === 'eggs')!.price - 20 / 0.6) < 1e-9, 'six eggs are 0.6 of the standard ten');
  assert.throws(() => readStatsSa(rows.filter((r) => r.F !== 'DIESEL'), '2026-11-01', ''), /no longer prices Diesel \(Per Litre\)/);
});
