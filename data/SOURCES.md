# Where the prices come from

Checked on 2026-12-20; the sources added on 2026-12-24 (Ireland to South Africa below) were checked that day. "Independent check" compares our figure with
a different organisation's figure. The site links every price to the table, file or series it was read from.

| Source | Run by | Goods | Updated | May we republish? | Independent check |
|---|---|---|---|---|---|
| [FAO FPMA](https://fpma.fao.org/giews/fpmat4/) | UN Food and Agriculture Organization | Food | Monthly or weekly | Yes, with credit, not to promote a business ([CC BY 4.0 plus FAO terms](https://www.fao.org/contact-us/terms/db-terms-of-use/en)) | Compared with WFP, see `out/report.md` |
| [WFP food prices](https://data.humdata.org/dataset/global-wfp-food-prices) | UN World Food Programme | Food, some fuel | Weekly file, mostly monthly prices | Yes, with credit (CC BY-IGO) | Compared with FAO, see `out/report.md`. Petrol: only 6 of 15 countries within 15% of GlobalPetrolPrices, the worst being places with shortages |
| [Weekly Oil Bulletin](https://energy.ec.europa.eu/data-and-analysis/weekly-oil-bulletin_en) | European Commission | Petrol, diesel | Weekly | Yes, with credit ([CC BY 4.0](https://commission.europa.eu/legal-notice_en)) | Petrol: 27 of 27 countries within 15% of GlobalPetrolPrices |
| [Eurostat](https://ec.europa.eu/eurostat) | European Commission | Household electricity and gas | Twice a year | Yes, with credit ([policy](https://ec.europa.eu/eurostat/help/copyright-notice)) | Electricity: 29 of 36 countries within 25% of GlobalPetrolPrices |
| [BLS average prices](https://www.bls.gov/cpi/) | US Bureau of Labor Statistics | Food, fuel, electricity, gas | Monthly | Yes, public domain | Petrol and electricity within 15% of GlobalPetrolPrices |
| [Statistics Canada](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810024501) | Government of Canada | Food, fuel | Monthly | Yes, with credit ([open licence](https://www.statcan.gc.ca/en/terms-conditions/open-licence)) | Petrol within 15% of GlobalPetrolPrices |
| [ONS shopping prices](https://www.ons.gov.uk/economy/inflationandpriceindices/articles/shoppingpricescomparisontool/latest) | UK Office for National Statistics | Food, fuel | Monthly | Yes, with credit ([Open Government Licence](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)) | Petrol within 15% of GlobalPetrolPrices |
| [PriceCatcher](https://open.dosm.gov.my/data-catalogue/pricecatcher) | Malaysian Ministry of Domestic Trade, published by the Department of Statistics Malaysia | 10 foods | Daily in about 2,000 shops, used as monthly averages | Yes, with credit ([CC BY 4.0](https://open.dosm.gov.my/data-catalogue/pricecatcher)) | Matches the government's fixed prices: coarse sugar RM 2.85 a kg, local rice about RM 26 per 10 kg, packet oil RM 2.50 a kg |
| [Malaysian fuel prices](https://data.gov.my/data-catalogue/fuelprice) | Malaysian Ministry of Finance | Petrol, diesel | Weekly | Yes, with credit ([CC BY 4.0](https://data.gov.my/data-catalogue/fuelprice)) | Matches the ministry's [release of 16 December 2026](https://www.mof.gov.my/portal/images/2026/12/16/Siaran-Media-Harga-Produk-Petrol-16122026.pdf): RM 3.37 and RM 4.22 |
| [Average retail prices](https://data.stat.gov.lv/pxweb/en/OSP_PUB/START__VEK__PC__PCC/PCC010m) | Central Statistical Bureau of Latvia | 12 foods, petrol, diesel | Monthly | Yes, with credit: the [portal](https://stat.gov.lv/en/about-osp) allows commercial and non-commercial use naming the source. Its licence text only loads in a browser, so this was read through a search index | Petrol and diesel within 12% of the EU Oil Bulletin |
| [Average retail prices](https://www.insee.fr/en/plan-du-site/famille-bdm/103157792) | INSEE, French statistics office | Tomatoes, onions, potatoes, petrol, diesel | Monthly | Yes, crediting "Source: Insee" and the update date ([Licence Ouverte 2.0](https://www.insee.fr/fr/information/2008466)) | Petrol and diesel within 14% of the EU Oil Bulletin |
| [Energy price cap](https://www.ofgem.gov.uk/your-energy-supply/your-energy-bill/energy-price-cap-unit-rates-and-standing-charges) | Ofgem, energy regulator for Great Britain | Household electricity and gas | Quarterly | Yes ([Open Government Licence](https://www.ofgem.gov.uk/copyright)) | Its rates reproduce Ofgem's own typical bill of £1,723 a year |
| [Consumer price releases](https://www.knbs.or.ke/cpi-and-inflation-rates/) | Kenya National Bureau of Statistics | 10 foods, fuel, household electricity | Monthly PDF | **No open licence:** the site says "All Rights Reserved". Used by the site owner's decision of 2026-12-21, crediting the bureau | Every row is checked against its own printed percentage changes. Maize is the same KES 72.97 FAO republishes, and fuel is within 1% of the regulator |
| [Pump prices](https://www.epra.go.ke/pump-prices) | Energy and Petroleum Regulatory Authority, Kenya | Petrol, diesel | Monthly, about 230 towns | **No open licence:** as above | Within 1% of the statistics bureau. Nairobi's price matches [press reports](https://www.kenyans.co.ke/news/130269-epra-announces-new-fuel-prices-petrol-drops-ksh22396-diesel-ksh22476) |
| [Retail Price Survey](https://www.e-stat.go.jp/en/statistics/00200571), table 0003421913 | Statistics Bureau of Japan, through the e-Stat API | 10 foods, petrol, household electricity and gas | Monthly, 81 cities, about 3 weeks after the month ends | [Compatible with CC BY 4.0](https://www.e-stat.go.jp/en/terms-of-use). **The site must show:** "This service uses API functions from e-Stat, however its contents are not guaranteed by government." It must also cite the survey and say we edited the figures | Within 14% of the agriculture ministry's separate survey (through FAO) for rice, flour, sugar, milk and potatoes, and about 5% for [onions and tomatoes](https://www.maff.go.jp/j/zyukyu/anpo/kouri/k_yasai/h22index.html). Petrol is within 2% of the energy ministry's average as reported in the press |
| [National Average Prices](https://data.cso.ie/table/CPM12), table CPM12 | Central Statistics Office, Ireland | 9 foods, petrol, diesel | Monthly | Yes, with credit ([CC BY 4.0](https://www.cso.ie/en/aboutus/whoweare/copyrightpolicy/)) | Petrol and diesel are about 20% above the EU Oil Bulletin, whose newest figure is a month later. Both are shown, marked as disputed |
| [Average consumer prices](https://data.csu.gov.cz/datastat/data/VYBER/CEN0101NT01), table CEN0101NT01 | Czech Statistical Office | 11 foods | Monthly | Yes ([CC BY 4.0](https://csu.gov.cz/conditions_for_use_and_further_dissemination)). **The site must say** our figures are derived data, converted to standard units and dollars | None yet |
| [Household consumption panel](https://www.mapa.gob.es/es/alimentacion/temas/consumo-tendencias/panel-de-consumo-alimentario/ultimos-datos/mes-a-mes-alimentacion) | Spanish Ministry of Agriculture, Fisheries and Food | 8 foods | Monthly PDF; the newest on 24 December 2026 covers October | Yes, citing the source ([legal notice](https://www.mapa.gob.es/es/atencion-al-ciudadano/aviso-legal), under Ley 37/2007) | None yet |
| [Fuel price survey](https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis) | ANP, Brazil's petroleum regulator | Petrol, diesel | Weekly, several thousand stations | **Only unchanged:** the gov.br site licence is [CC BY-ND 3.0](https://creativecommons.org/licenses/by-nd/3.0/). We show ANP's real figure as published, with our dollar conversion beside it. Whether a conversion counts as a derivative is **for the site owner to decide** | None yet |
| [Average prices of main commodities](https://data.1212.mn/pxweb/en/NSO/NSO__Economy,%20environment__Consumer%20Price%20Index/DT_NSO_0600_019V1.px/), table DT_NSO_0600_019V1 | National Statistics Office of Mongolia | 10 foods, petrol, diesel | Monthly, 21 provinces and Ulaanbaatar | Yes, with credit ([CC BY 4.0](https://www.nso.mn/en/terms_of_use)) | Not independent: rice, flour, potatoes and beef are within 11% of the copy FAO republishes from the same office |
| [Average retail prices of selected items](https://tablebuilder.singstat.gov.sg/table/TS/M213761), table M213761 | Singapore Department of Statistics, published on [data.gov.sg](https://data.gov.sg/datasets/d_e9ef18f5c10191a1798c49b7ae88d37f/view) | 9 foods, petrol, diesel | Monthly | Yes ([Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence)). **The site must show** "Contains information from Average Retail Prices Of Selected Consumer Items, Monthly accessed on {date} from data.gov.sg which is made available under the terms of the Singapore Open Data Licence version 1.0", with a link to the licence, and must not suggest the government endorses it | None yet |
| [Average prices for energy and fuels](https://www.bfs.admin.ch/bfs/de/home/statistiken/preise.html), table su-d-05.02.91 | Swiss Federal Statistical Office | Petrol, diesel, household electricity and gas | Monthly | Yes: "Open use, must provide the source", as stated in the file's own record on the office's asset service ([terms](https://opendata.swiss/en/terms-of-use)) | None yet |
| [Weekly fuel price monitoring](https://www.mbie.govt.nz/building-and-energy/energy-and-natural-resources/energy-statistics-and-modelling/energy-statistics/weekly-fuel-price-monitoring) | New Zealand Ministry of Business, Innovation and Employment | Petrol (regular 91), diesel | Weekly | Yes, with credit ([CC BY 4.0](https://www.mbie.govt.nz/copyright)). Read through a browser, see below | None yet |
| [CPI average prices, all urban areas](https://www.statssa.gov.za/?page_id=1854&PPN=P0141), P0141 | Statistics South Africa | 12 foods, diesel | Monthly | Yes, crediting Stats SA as the source of the basic data and saying the processing is our own ([copyright notice](https://www.statssa.gov.za/?page_id=425)). Read through a browser, see below | Not independent: FAO republishes nine of these goods from Stats SA, and its figures match to the cent |
| [Station prices](https://publicacionexterna.azurewebsites.net/publicaciones/prices) (**switched off**) | Comisión Nacional de Energía, Mexico's energy regulator | Petrol, diesel | Daily, about 13,800 stations | **Not confirmed for this feed.** The same data is published under CC BY 4.0 on [datos.gob.mx](https://www.datos.gob.mx/dataset/petroliferos), but its newest station price file there covers 2025 only | National averages of MXN 23.72 and 26.98, against [Profeco's 23.69 and 26.98](https://www.tiempo.com.mx/local/promedia-diesel-2698-y-gasolina-regular-2369-en-mexico-profeco/) for 11 December 2026 |
| [Pink Sheet](https://www.worldbank.org/en/research/commodity-markets) | World Bank | Crude oil benchmarks | Monthly | Probably: the World Bank's [default is CC BY 4.0](https://datacatalog.worldbank.org/public-licenses), but this file states no licence | None yet |
| [JODI-Oil](https://www.jodidata.org/oil/database/data-downloads.aspx) | Joint Organisations Data Initiative | Crude imports and exports | Monthly | Not confirmed: free to download, no terms found | None yet |
| [EIA International](https://www.eia.gov/international/data/) | US Energy Information Administration | Gas and electricity trade | Yearly | Yes, the file marks each series "copyright: None" | None yet |
| [FAOSTAT](https://www.fao.org/faostat/) | UN Food and Agriculture Organization | Food imports and exports | Yearly | Same as FAO above | None yet |
| [Frankfurter](https://frankfurter.dev/) | Open-source project using central bank rates | Exchange rates | Daily | Yes, its blended rates are free to use | 153 of 158 currencies within 2% of ExchangeRate-API. Furthest apart: Sudan (18%) and Iran (12%) |

GlobalPetrolPrices is a private company whose terms do not allow republishing. We used its public pages once, by hand, to check our
figures. Nothing from it is stored or shown.

## When sources disagree

Checked on 2026-12-20 over January 2023 to December 2026, in the 66 countries both FAO and WFP cover. A "reversing spike" is a
price that jumps or falls by more than half and is back the next month, which is almost always a typing or unit error.

| Who collected the prices | Monthly prices | Reversing spikes per 1,000 | Same price 4+ months running |
|---|---|---|---|
| WFP | 632,423 | 2.7 | 15.9% |
| Statistics offices, via FAO | 24,000 | 1.0 | 15.6% |
| Ministries and other government bodies, via FAO | 6,932 | 2.2 | 4.4% |
| FEWS NET, via FAO | 4,223 | 0.7 | 23.7% |

What we do with this:

- **Data read straight from a government** (statistics offices, Malaysia's price survey and fuel prices, Ofgem, Kenya's energy
  regulator, Eurostat, the EU Oil Bulletin, Spain's agriculture ministry and Brazil's petroleum regulator) is always shown when
  current. Our other checks exist to catch errors in copies.
- **A statistics office settles a disagreement** with WFP or others when the two are no more than 2 times apart. Wider gaps
  usually mean different products or places, and stay held back.
- **Two governments' figures never overrule each other.** When both are read straight from a government, as Ireland's statistics
  office and the EU Oil Bulletin are, the preferred one is shown and the site marks the pair as disputed, with both figures,
  their dates and their links. These pairs often cover different dates: a monthly average against the newest week.
- **One collector spelt two ways is one collector.** FAO calls Mongolia's office "National Statistical Office", and the office
  calls itself "National Statistics Office"; they are not counted as two opinions.
- **Copies are recognised by the published figure, not only the converted one.** WFP's Bolivian prices are the statistics office's
  figures with the quantity changed to "KG" (potatoes priced per arroba of 11.5 kg, sugar per kg labelled per pound), so they are
  treated as the same data and FAO's correctly labelled copy is used.
- **Food prices unchanged for 4+ months in every market count from when they last changed**, because they were probably carried
  forward rather than collected again. Fuel and energy are exempt, since governments often fix those prices for months.
- **Refugee camp markets never count towards a national price.** WFP's Algerian prices come only from the camps near Tindouf,
  and 13 of its 63 Kenyan and 13 of its 23 Ugandan markets are camps or refugee settlements.
- **Prices a person found wrong** are listed in `reviews.ts` with the reason, for example FEWS NET's Nairobi cooking oil at KES 600
  a litre against the Kenyan statistics office's national average of KES 361.

## Shop prices only

The site shows retail (shop) prices only. FAO and WFP also publish wholesale prices, but they cover too few countries to fill a
map, so they are not loaded.

## How the newer sources are read

- **Malaysia:** every ordinary variety and brand of each good is used, and each shop counts once. Left out: glutinous, basmati,
  fragrant, brown and red rice; flavoured milk; soya beans; buffalo meat; and the subsidised packet cooking oil (RM 2.50 a kg,
  sold in limited amounts). Wholesale markets and restaurants are left out. Wheat flour is left out: the general-purpose flour
  has no recent prices, and we could not confirm what the "NGP" flours, at 2.5 times its controlled price, are.
- **Malaysian petrol** is the price anyone can buy at (RON95, RM 3.37 in mid-December 2026). Citizens can buy a monthly quota
  at RM 1.99 under the BUDI95 subsidy, which is not used.
- **France:** beef is left out. INSEE's only current beef series are steak cuts, two to three times the price of the minced
  beef other countries report, and its minced beef series has stopped.
- **Great Britain:** the price cap for a typical household paying by Direct Debit, with the daily standing charge spread over
  Ofgem's typical use (2,500 kWh of electricity and 9,500 kWh of gas a year), as Eurostat and BLS include fixed charges.
  Northern Ireland is not covered by the cap.
- **Kenya:** the bureau's table lists different goods each month (cooking oil was in October 2026 but not November), so the last
  four releases are read and the newest figure for each good is used. Electricity is the 200 kWh monthly bill. Fuel is the highest
  price stations may charge, averaged over every listed town; Nairobi is about 1% cheaper.
- **Japan:** the price table gives yen but no quantity, so each pack size is read from the bureau's monthly
  [specification sheet](https://www.stat.go.jp/data/kouri/doukou/3.html). If an item's size can't be read, Japan is skipped and the
  report says so. The price is the plain average of the surveyed cities. It includes sales tax and leaves out short sales, so rice
  is about 20% above what supermarket tills record. Beef is imported chuck or round, from 47 cities; domestic beef is left out
  because it is loin, at twice the price. Chicken is left out because it is thigh meat, not whole birds. Petrol leaves out
  self-service stations. Electricity is the bill for 402 kWh a month, and gas for 1,465 MJ (407 kWh). The key belongs in `.env`
  or, for the daily job, an encrypted GitHub secret called `ESTAT_APP_ID`; e-Stat does not allow sharing it.
- **Shop and station lists** (Malaysia, Mexico): prices more than twice or under half the item's national middle price are
  dropped as entry errors, 0.1% of Malaysian shop prices in November 2026.

- **Ireland:** each item's pack size is read from its label (flour per 2 kg, chicken 1.6 kg, eggs per half dozen, potatoes 2.5 kg)
  and turned into the standard unit. Beef is sliced or diced beef, the nearest to the minced beef others report.
- **Czechia:** the pack size is read from the bracket in each item's name, such as "[1 kg]". The office says these prices come
  from supermarket chains' till records and calls them approximate.
- **Spain:** the panel does not publish prices. We divide what about 12,500 households spent on each good in the month by the
  amount they bought, so the price is a mix of brands, shops and offers. Beef and chicken include every fresh cut bought. The
  report's newest month must match the month in its file name, or Spain is skipped.
- **Brazil:** the newest week's average for ordinary petrol (gasolina comum) and S10 diesel, in reais a litre. Brazilian petrol
  contains ethanol by law.
- **Mongolia:** the plain average of the 21 provinces and Ulaanbaatar; the office's regional totals are left out so no area counts
  twice. Milk is packed milk, a carton of 1 litre.
- **Singapore:** each item is read in the pack the office prices (rice per 5 kg, sugar and cooking oil per 2 kg, beef per 500 g)
  and turned into the standard unit. Beef is frozen beef cubes, the stewing beef nearest to what others report; chilled ribeye
  costs four times as much. "Small onions" are left out, because in Singapore the name usually means shallots. Petrol is 95 octane.
- **Switzerland:** each month's table is a new file, so the office's asset service is asked for the current release of
  su-d-05.02.91. Electricity is the tariff for consumption type H2 (a 4-room flat with an electric cooker, 2,500 kWh a year), and
  gas for type II (20,000 kWh a year), both with all charges. Switzerland has no published average food prices that we found.

- **New Zealand:** MBIE's weekly table gives, for each fuel, the importer's cost, the taxes, the margin and the board price, the
  national average of what stations display. The board price is used, for regular petrol (91) and diesel. A national price
  averages its newest month, so only the newest week is kept, with the last week of each earlier month for the 6-month history.
  Figures are shown as published, in New Zealand cents a litre. Diesel looks cheap because diesel vehicles pay road user charges
  instead of fuel tax. The newest weeks are marked provisional by MBIE, and so on the site.
- **South Africa:** one pack per item. Where FAO republishes the item, it is FAO's pack, so the two can be compared: 1 kg rice,
  2.5 kg bread flour and sugar, 750 ml sunflower oil, long-life full cream milk, eggs by the six and brisket. Onions, tomatoes,
  dried beans and diesel are not in FAO's copy. Maize meal is left out, because the site's maize is the grain. Each run finds the
  newest file on the P0141 page.

## Sites that turn away programs

At the site owner's request, publishers whose data is open but whose firewalls turn away programs are read through a real
browser: Edge or Chrome, run without a window by `lib/browser.ts`, presenting itself as a person's desktop browser. It loads one
of the site's pages to pass the firewall's check, then downloads the file from inside that page. One tab is used at a time and
files are cached (20 hours; a week for Stats SA's monthly file), so each site sees about one visit a day.

| Site | Firewall | What its rules say | Result |
|---|---|---|---|
| New Zealand MBIE | Incapsula: programs get a 212-byte challenge page | Content is [CC BY 4.0](https://www.mbie.govt.nz/copyright). Its robots.txt shuts out only generated PDFs, admin and change pages, not the data files. The copyright and disclaimer pages say nothing about automated access | Read: petrol and diesel, weekly |
| Statistics South Africa | Incapsula on its pages; the file itself downloads normally | Free use, [crediting Stats SA](https://www.statssa.gov.za/?page_id=425). Its robots.txt allows everything | Read: 12 foods and diesel, monthly |
| Mexico, datos.gob.mx | Its file server refuses programs (403) | CC BY 4.0. Its robots.txt asks for 10 seconds between pages and shuts out `/api/` | The browser gets through, but the newest station price file covers 2025 only, so it is not used |
| Statistics Canada | Refuses the browser too: its check had not cleared after 60 seconds | Open licence | Read, as before, through its Web Data Service |

A firewall is the publisher's own choice, even when the data is open, and a publisher could object to this or change its check.
If a check stops letting the browser through, that source fails with an error naming the site and the run carries on without
it. The machine running the daily job needs Edge or Chrome; elsewhere, set `BROWSER_PATH` to a Chromium-based browser.

## The site

`npm run check-data` writes `out/site.json`: every price, including those held back and why, its sources, the exchange rate used
and up to 12 links per source. `npm run build-site` turns it into `dist/index.html`, one page with nothing to fetch. It refuses
to write anything if a price has no link or a source has no entry in `catalogue.ts`, which holds each source's licence, the
credit it asks for and any notice it requires.

Each price lists the figures it was averaged from, up to 12 per dataset and always including the cheapest and the dearest:
the market, the product as the source names it, the figure exactly as published in its own unit, the date, the collector and
the last 6 months of that series, with a link to where it was read. FAO's links lead to its raw data for one series (JSON),
so the page shows the same figures in words beside them.

`npm run check-links` checks every link the site shows, about 1,300, in under a minute. A link refused to a program, whether
by an error or by a challenge page sent as an ordinary answer, is opened again in the browser described above. On 24 December
2026 that was 2 pages each at MBIE and Stats SA. Statistics Canada refuses the browser too, so each table is checked through its
Web Data Service. The Humanitarian Data Exchange asks visitors to wait 10 seconds between pages, so 3 of its pages are opened
in the browser that far apart, and every dataset is checked against HDX's own records. FAO's server stalls under many requests, so every series is checked against FAO's list of series and five are
fetched. Kenya's statistics bureau leaves out part of its certificate chain; the checker supplies it, as the Kenyan reader
does, and still checks the connection fully.

## News reports

Checked on 2026-12-24 for countries with no price: the UAE, Australia, Thailand, Vietnam and Ghana.

- **Fuel prices set by a government are reported accurately.** Gulf News, Khaleej Times and The National all give the same UAE
  prices for December 2026 (Super 98 AED 3.28, diesel AED 4.24), because they copy the Fuel Price Committee's announcement.
  Earlier checks found the same: press figures matched Kenya's regulator, Mexico's Profeco and Japan's energy ministry within 2%.
- **Other news figures are not reliable enough.** Australian reports quote an industry body's weekly average (the Australian
  Institute of Petroleum), not a government. Thai reports give Bangkok station prices that change every few days and
  sometimes disagree between articles. Vietnamese reports often have no year, so 2025 and 2026 prices are easily mixed up.
  Ghanaian food reports quote wholesale prices per tonne, single markets, or percentage changes, and one outlet that
  appeared in the search describes itself as an automated AI newsroom.
- **News is never used as a source here.** A report is at best a copy of an official figure, so we read the original
  instead. News articles are also copyrighted, their terms forbid automated collection, and prices written in sentences
  cannot be read reliably every day.
- **News did point to usable originals.** Singapore's and Switzerland's statistics offices, now read directly. Others are
  listed below.

## Sources we could not use

- **World Bank Global Fuel Prices Database:** its newest figures are from April 2025, too old to show.
- **Philippines:** the statistics authority's current retail price tables stop in 2021.
- **Slovenia** stopped publishing monthly average prices in 2017. **Estonia** and **Finland** have no current table of average
  prices, and **Belgium's** Statbel publishes indices only.
- **New Zealand food:** Stats NZ warns that its weighted average prices are not accurate price levels, so they are not used.
- **Argentina:** the energy ministry's fuel price portal did not answer.
- **UAE fuel:** the Fuel Price Committee's monthly prices are official and widely reported, but there is no machine-readable
  file and no stated licence; adding them would mean typing them in each month.
- **Australia fuel:** the regular national average comes from the Australian Institute of Petroleum, an industry body, and
  the competition regulator's (ACCC) reports are quarterly PDFs.
- **Mexico:** the openly licensed copy on datos.gob.mx stops in 2025 (read through a browser on 24 December 2026), and the live
  station feed states no licence. The reader is written and tested but switched off, so Mexico stays grey for now.

## Known faults in the sources, and what we do

- **FAO writes some units as fractions**, such as South African eggs per "1/2 Dozen". These are now read; before, the eggs
  were dropped.
- **FAO's unit factors are wrong for some series.** "900 gms" and "400 gms" each appear with two different factors, and "6 lbs" is
  upside down. We work out sizes from the label.
- **FAO's dollar prices can be wrong.** Sierra Leone dropped three zeros from its currency, and FAO mixes old prices with the new
  rate, giving rice at $701 per kg. We convert every price ourselves.
- **FAO labels Belarus prices with the old currency code (BYR)**, but the figures are in today's roubles. We read them as
  today's roubles; reading them as old roubles gave $0.000 a kg.
- **WFP's dollar prices can use old exchange rates.** Afghanistan is converted at 45 per dollar when the rate is about 67.
- **FAO and WFP overlap.** About a third of FAO's current retail series come from WFP, and WFP lists government agencies or FAO itself as
  contributors in most countries. Prices from a shared collector, or datasets with 20% or more identical prices, never count as agreement.
- **Fuel surveys in shortages record street sellers.** We hold a country's fuel price back when its markets are more than 1.5x apart.
- **Official exchange rates can be fiction.** When most goods in a country look over 3x too expensive, we hold the whole country back.
