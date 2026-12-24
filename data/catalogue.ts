import type { SourceId } from './lib/types.ts';

/** What a reader needs to judge a source and check its figures: who publishes it, where, under what terms. */
export interface SourceInfo {
  /** The dataset's own name. */
  name: string;
  publisher: string;
  /** Where the dataset is described and can be downloaded. */
  home: string;
  /** Read straight from a government, regulator or the EU, rather than a copy relayed by others. */
  official: boolean;
  licence: string;
  licenceUrl: string;
  /** The credit shown with every price from this source. */
  credit: string;
  /** A statement the source requires the site to show, word for word. */
  notice?: string;
  /** How the price is measured, and what to bear in mind when comparing it. */
  caveat?: string;
  /** How we checked this source against a different organisation's figures, if we could. */
  check?: string;
}

export const CATALOGUE: Record<SourceId, SourceInfo> = {
  fao: {
    name: 'Food Price Monitoring and Analysis (FPMA)', publisher: 'UN Food and Agriculture Organization', official: false,
    home: 'https://fpma.fao.org/giews/fpmat4/', licence: 'CC BY 4.0, with FAO database terms',
    licenceUrl: 'https://www.fao.org/contact-us/terms/db-terms-of-use/en', credit: 'Source: FAO GIEWS FPMA Tool',
    caveat: 'FAO republishes prices collected by ministries, statistics offices, FEWS NET and WFP. The collector is named with each price. We convert every price ourselves rather than use FAO\'s dollar figures.',
    check: 'Compared with WFP where both cover a country; prices that share a collector or many identical figures never count as agreement.',
  },
  wfp: {
    name: 'Global market monitor food prices', publisher: 'UN World Food Programme', official: false,
    home: 'https://data.humdata.org/dataset/global-wfp-food-prices', licence: 'CC BY-IGO', licenceUrl: 'https://creativecommons.org/licenses/by/3.0/igo/',
    credit: 'Source: WFP, via the Humanitarian Data Exchange',
    caveat: 'Market surveys, often in places with conflict or shortages. Markets inside refugee camps are left out. Fuel recorded during shortages can be street prices.',
    check: 'Compared with FAO where both cover a country. Petrol: 6 of 15 countries within 15% of GlobalPetrolPrices, checked once by hand.',
  },
  'eu-oil': {
    name: 'Weekly Oil Bulletin', publisher: 'European Commission (Directorate-General for Energy)', official: true,
    home: 'https://energy.ec.europa.eu/data-and-analysis/weekly-oil-bulletin_en', licence: 'CC BY 4.0', licenceUrl: 'https://commission.europa.eu/legal-notice_en',
    credit: 'Source: European Commission, Weekly Oil Bulletin', caveat: 'Pump prices including all taxes, reported by each member state.',
    check: 'Petrol: 27 of 27 countries within 15% of GlobalPetrolPrices, checked once by hand.',
  },
  eurostat: {
    name: 'Electricity and gas prices for household consumers', publisher: 'Eurostat', official: true,
    home: 'https://ec.europa.eu/eurostat/web/energy/database', licence: 'Free reuse with credit', licenceUrl: 'https://ec.europa.eu/eurostat/help/copyright-notice',
    credit: 'Source: Eurostat (nrg_pc_204, nrg_pc_202)',
    caveat: 'Twice a year. A household using 2,500 to 5,000 kWh of electricity, or 20 to 200 GJ of gas, a year, with all taxes and fixed charges.',
    check: 'Electricity: 29 of 36 countries within 25% of GlobalPetrolPrices, checked once by hand.',
  },
  bls: {
    name: 'Average price data', publisher: 'US Bureau of Labor Statistics', official: true,
    home: 'https://www.bls.gov/cpi/factsheets/average-prices.htm', licence: 'Public domain', licenceUrl: 'https://www.bls.gov/opub/copyright-information.htm',
    credit: 'Source: US Bureau of Labor Statistics', caveat: 'US city averages, collected for the consumer price index.',
    check: 'Petrol and electricity within 15% of GlobalPetrolPrices, checked once by hand.',
  },
  statcan: {
    name: 'Monthly average retail prices', publisher: 'Statistics Canada', official: true,
    home: 'https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810024501', licence: 'Statistics Canada Open Licence',
    licenceUrl: 'https://www.statcan.gc.ca/en/terms-conditions/open-licence', credit: 'Source: Statistics Canada, tables 18-10-0245-01 and 18-10-0001-01',
    check: 'Petrol within 15% of GlobalPetrolPrices, checked once by hand.',
  },
  ons: {
    name: 'Shopping prices comparison tool', publisher: 'UK Office for National Statistics', official: true,
    home: 'https://www.ons.gov.uk/economy/inflationandpriceindices/articles/shoppingpricescomparisontool/latest',
    licence: 'Open Government Licence v3.0', licenceUrl: 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
    credit: 'Source: Office for National Statistics, licensed under the Open Government Licence v3.0',
    check: 'Petrol within 15% of GlobalPetrolPrices, checked once by hand.',
  },
  pricecatcher: {
    name: 'PriceCatcher', publisher: 'Malaysian Ministry of Domestic Trade and Cost of Living, published by the Department of Statistics Malaysia', official: true,
    home: 'https://open.dosm.gov.my/data-catalogue/pricecatcher', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    credit: 'Source: PriceCatcher, OpenDOSM', caveat: 'Daily prices in about 2,000 shops, used as each shop\'s monthly average. Prices more than twice or under half the middle price are dropped as entry errors.',
    check: 'Matches the government\'s fixed prices: coarse sugar RM 2.85 a kg, local rice about RM 26 per 10 kg.',
  },
  'mys-fuel': {
    name: 'Fuel prices', publisher: 'Malaysian Ministry of Finance', official: true,
    home: 'https://data.gov.my/data-catalogue/fuelprice', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    credit: 'Source: Ministry of Finance, data.gov.my', caveat: 'The unsubsidised RON95 price anyone can buy at. Citizens can buy a monthly quota for less.',
    check: 'Matches the ministry\'s release of 16 December 2026: RM 3.37 and RM 4.22.',
  },
  'csb-lv': {
    name: 'Average retail prices (PCC010m)', publisher: 'Central Statistical Bureau of Latvia', official: true,
    home: 'https://data.stat.gov.lv/pxweb/en/OSP_PUB/START__VEK__PC__PCC/PCC010m', licence: 'Free reuse naming the source', licenceUrl: 'https://stat.gov.lv/en/about-osp',
    credit: 'Source: Central Statistical Bureau of Latvia', check: 'Petrol and diesel within 12% of the EU Oil Bulletin.',
  },
  insee: {
    name: 'Average consumer prices', publisher: 'INSEE, French national statistics office', official: true,
    home: 'https://www.insee.fr/en/plan-du-site/famille-bdm/103157792', licence: 'Licence Ouverte 2.0', licenceUrl: 'https://www.insee.fr/fr/information/2008466',
    credit: 'Source: Insee', caveat: 'Metropolitan France. Beef is left out because INSEE\'s only current series are steak cuts.',
    check: 'Petrol and diesel within 14% of the EU Oil Bulletin.',
  },
  ofgem: {
    name: 'Energy price cap', publisher: 'Ofgem, energy regulator for Great Britain', official: true,
    home: 'https://www.ofgem.gov.uk/your-energy-supply/your-energy-bill/energy-price-cap-unit-rates-and-standing-charges',
    licence: 'Open Government Licence v3.0', licenceUrl: 'https://www.ofgem.gov.uk/copyright', credit: 'Source: Ofgem',
    caveat: 'The most a supplier may charge on a default tariff paid by Direct Debit, with the standing charge spread over a typical year\'s use. Not Northern Ireland.',
    check: 'Its rates reproduce Ofgem\'s own typical bill of £1,723 a year.',
  },
  'cne-mx': {
    name: 'Station prices', publisher: 'Comisión Nacional de Energía, Mexico', official: true,
    home: 'https://www.datos.gob.mx/dataset/petroliferos', licence: 'Not confirmed for the live feed', licenceUrl: 'https://www.datos.gob.mx/dataset/petroliferos',
    credit: 'Source: Comisión Nacional de Energía', caveat: 'Switched off until its licence is settled.',
  },
  knbs: {
    name: 'Consumer price indices and inflation rates', publisher: 'Kenya National Bureau of Statistics', official: true,
    home: 'https://www.knbs.or.ke/cpi-and-inflation-rates/', licence: 'All rights reserved; used by the site owner\'s decision of 2026-12-21, with credit',
    licenceUrl: 'https://www.knbs.or.ke/', credit: 'Source: Kenya National Bureau of Statistics',
    caveat: 'Each month\'s table lists only some goods, so the newest figure from the last four releases is used.',
    check: 'Every row is checked against its own printed percentage changes. Maize matches FAO\'s copy; fuel is within 1% of the regulator.',
  },
  epra: {
    name: 'Pump prices', publisher: 'Energy and Petroleum Regulatory Authority, Kenya', official: true,
    home: 'https://www.epra.go.ke/pump-prices', licence: 'All rights reserved; used by the site owner\'s decision of 2026-12-21, with credit',
    licenceUrl: 'https://www.epra.go.ke/', credit: 'Source: Energy and Petroleum Regulatory Authority',
    caveat: 'The highest price stations may charge, averaged over about 230 towns.', check: 'Within 1% of the statistics bureau.',
  },
  'estat-jp': {
    name: 'Retail Price Survey, table 0003421913', publisher: 'Statistics Bureau of Japan, through e-Stat', official: true,
    home: 'https://www.e-stat.go.jp/en/statistics/00200571', licence: 'e-Stat terms of use (compatible with CC BY 4.0)', licenceUrl: 'https://www.e-stat.go.jp/en/terms-of-use',
    credit: 'Source: Retail Price Survey, Statistics Bureau of Japan (e-Stat). Edited by this site: converted to standard units and US dollars.',
    notice: 'This service uses API functions from e-Stat, however its contents are not guaranteed by government.',
    caveat: 'The plain average of 81 cities, including sales tax. Beef is imported chuck or round; chicken is left out because it is thigh meat.',
    check: 'Within 14% of the agriculture ministry\'s separate survey for rice, flour, sugar, milk and potatoes. Petrol within 2% of the energy ministry\'s average.',
  },
  'cso-ie': {
    name: 'National Average Prices (CPM12)', publisher: 'Central Statistics Office, Ireland', official: true,
    home: 'https://data.cso.ie/table/CPM12', licence: 'CC BY 4.0', licenceUrl: 'https://www.cso.ie/en/aboutus/whoweare/copyrightpolicy/',
    credit: 'Source: Central Statistics Office, Ireland (CPM12)',
    caveat: 'Collected with the consumer price index. Beef is sliced or diced beef, the nearest to the minced beef others report.',
  },
  czso: {
    name: 'Average consumer prices of selected goods (CEN0101NT01)', publisher: 'Czech Statistical Office', official: true,
    home: 'https://data.csu.gov.cz/datastat/data/VYBER/CEN0101NT01', licence: 'CC BY 4.0', licenceUrl: 'https://csu.gov.cz/conditions_for_use_and_further_dissemination',
    credit: 'Source: Czech Statistical Office (CC BY 4.0). Derived data: converted to standard units and US dollars by this site.',
    caveat: 'Worked out from supermarket chains\' till records. The office calls these prices approximate.',
  },
  'mapa-es': {
    name: 'Household food consumption panel, monthly report', publisher: 'Spanish Ministry of Agriculture, Fisheries and Food', official: true,
    home: 'https://www.mapa.gob.es/es/alimentacion/temas/consumo-tendencias/panel-de-consumo-alimentario/ultimos-datos/mes-a-mes-alimentacion',
    licence: 'Free reuse citing the source (Ley 37/2007)', licenceUrl: 'https://www.mapa.gob.es/es/atencion-al-ciudadano/aviso-legal',
    credit: 'Source: Ministerio de Agricultura, Pesca y Alimentación, Panel de Consumo Alimentario',
    caveat: 'What about 12,500 households paid: the month\'s spending divided by the amount bought, so a mix of brands, shops and offers. Beef and chicken include every fresh cut bought.',
  },
  'anp-br': {
    name: 'Fuel price survey, weekly national summary', publisher: 'ANP, Brazil\'s National Agency of Petroleum, Natural Gas and Biofuels', official: true,
    home: 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis',
    licence: 'CC BY-ND 3.0 (gov.br site licence): shown unchanged, with credit', licenceUrl: 'https://creativecommons.org/licenses/by-nd/3.0/',
    credit: 'Source: ANP, Levantamento de Preços de Combustíveis',
    caveat: 'The average price found at several thousand stations in the newest survey week. Brazilian petrol contains ethanol by law.',
  },
  'nso-mn': {
    name: 'Average price of main selected commodities (DT_NSO_0600_019V1)', publisher: 'National Statistics Office of Mongolia', official: true,
    home: 'https://data.1212.mn/pxweb/en/NSO/NSO__Economy,%20environment__Consumer%20Price%20Index/DT_NSO_0600_019V1.px/',
    licence: 'CC BY 4.0', licenceUrl: 'https://www.nso.mn/en/terms_of_use', credit: 'Source: National Statistics Office of Mongolia, 1212.mn',
    caveat: 'The plain average of the 21 provinces and Ulaanbaatar.',
    check: 'Rice, flour, potatoes and beef are within 11% of the copy FAO republishes. That copy comes from the same office, so it shows the figures were read correctly, not that they are right.',
  },
  singstat: {
    name: 'Average Retail Prices Of Selected Consumer Items, Monthly (M213761)', publisher: 'Singapore Department of Statistics', official: true,
    home: 'https://tablebuilder.singstat.gov.sg/table/TS/M213761',
    licence: 'Singapore Open Data Licence 1.0', licenceUrl: 'https://data.gov.sg/open-data-licence',
    credit: 'Source: Singapore Department of Statistics, via data.gov.sg',
    notice: 'Contains information from Average Retail Prices Of Selected Consumer Items, Monthly accessed on {date} from data.gov.sg which is made available under the terms of the Singapore Open Data Licence version 1.0 (https://data.gov.sg/open-data-licence).',
    caveat: 'Average prices from the consumer price survey of shops and service providers. The office says they show typical price levels, not pure price changes, because the brands and shops priced change between baskets.',
  },
  'fso-ch': {
    name: 'Average prices for energy and fuels (su-d-05.02.91)', publisher: 'Swiss Federal Statistical Office', official: true,
    home: 'https://www.bfs.admin.ch/bfs/de/home/statistiken/preise.html',
    licence: 'Open use, naming the source (OPEN-BY)', licenceUrl: 'https://opendata.swiss/en/terms-of-use',
    credit: 'Source: Swiss Federal Statistical Office (FSO), consumer price index',
    caveat: 'Monthly averages from the consumer price index. Electricity is the tariff for a 4-room flat using 2,500 kWh a year, gas for a household using 20,000 kWh, both with all charges.',
  },
  'mbie-nz': {
    name: 'Weekly fuel price monitoring', publisher: 'New Zealand Ministry of Business, Innovation and Employment', official: true,
    home: 'https://www.mbie.govt.nz/building-and-energy/energy-and-natural-resources/energy-statistics-and-modelling/energy-statistics/weekly-fuel-price-monitoring',
    licence: 'CC BY 4.0', licenceUrl: 'https://www.mbie.govt.nz/copyright',
    credit: 'Source: Ministry of Business, Innovation and Employment (MBIE), weekly fuel price monitoring, licensed under CC BY 4.0',
    caveat: 'The national average board price, what stations display, each week. Diesel carries almost no fuel tax because diesel vehicles pay road user charges instead. The newest weeks are provisional and can be revised. Read through a browser, because the ministry\'s website turns away programs.',
  },
  statssa: {
    name: 'CPI average prices, all urban areas (P0141)', publisher: 'Statistics South Africa', official: true,
    home: 'https://www.statssa.gov.za/?page_id=1854&PPN=P0141',
    licence: 'Free use, crediting Stats SA', licenceUrl: 'https://www.statssa.gov.za/?page_id=425',
    credit: 'Source: Statistics South Africa (Stats SA), for the basic data. The conversions to standard units and dollars, and the analysis, are this site\'s own processing of the data.',
    caveat: 'Average prices collected for the consumer price index in urban areas, each item in a stated pack. Read through a browser, because the Stats SA website turns away programs.',
  },
};
