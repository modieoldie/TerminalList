# World Goods Prices

What everyday goods cost in shops around the world, in US dollars, on one map. Prices come from governments, statistics
offices and UN agencies, and every price links to the table, file or series it was read from, so anyone can check it.

It covers 17 goods: 13 foods (rice, wheat flour, maize, sugar, cooking oil, milk, eggs, potatoes, onions, tomatoes, dry
beans, chicken and beef), petrol, diesel, and household electricity and gas. The latest run read 24 sources and shows 899
prices in 138 countries.

## Quick start

You need Node.js 24 or later. Edge or Chrome is needed only for the two sources whose websites turn away programs (see
below).

```sh
npm install
npm run check-data    # download every source and write data/out/
npm run check-run     # say whether that run is fit to publish, compared with the last one committed
npm run build-site    # turn data/out/site.json into dist/index.html
npm test              # parser and analysis tests
npm run check-links   # check every link the site shows
```

Open `dist/index.html` in a browser. It is a single file with everything inside it, so it also works on any static host.

## Settings

The pipeline reads a `.env` file in the project folder, if there is one. It is ignored by git: never commit it.

| Variable | Needed for | Without it |
|---|---|---|
| `ESTAT_APP_ID` | Japan's retail price survey. A free application ID from [e-Stat](https://www.e-stat.go.jp/api/) | Japan is skipped |
| `BROWSER_PATH` | A Chromium-based browser the pipeline doesn't find by itself | New Zealand and South Africa fail if no Edge or Chrome is installed |

A source that fails doesn't stop the run. The run finishes and lists it under `FAILED SOURCES`.

## Daily updates

[`.github/workflows/update-prices.yml`](.github/workflows/update-prices.yml) runs on GitHub every day at 06:17 UTC. It
reads every source, builds the site, commits `data/out/`, and keeps the built site with the run for 14 days. It can also be
started by hand from the repository's Actions tab, and it runs whenever the workflow file itself changes.

Before it commits anything, `npm run check-run` compares the run with the last one committed and refuses it if:

- the prices shown, or the countries with a price, fell by more than a tenth;
- a good that had at least 8 prices shown lost more than a quarter of them;
- more than a quarter of the sources failed, or there is nothing to show.

A refused run fails the workflow, so GitHub emails about it, and the last published prices stay in place. The refused
run's `data/out/` is kept with the run: its `report.md` lists the sources that failed. A source that fails in a run that is
still published shows as a warning on the run's page and in the commit message. When a loss is expected, for example
because a source has closed, start the workflow by hand and tick **Publish even if the run lost too many prices**.

Set up once, under the repository's **Settings → Secrets and variables → Actions**:

| Name | Kind | What it does |
|---|---|---|
| `ESTAT_APP_ID` | Secret | Japan's key, as in `.env`. Without it, Japan is skipped and listed as failed |
| `DEPLOY_PAGES` | Variable | Set to `true` to also publish the site on GitHub Pages. First set **Settings → Pages → Source** to GitHub Actions |

## How a price is chosen

Each source's prices are converted to a standard unit (a kilogram, a litre, ten eggs, a kWh) and to US dollars at the
exchange rate for the price's date, using [Frankfurter](https://frankfurter.dev/)'s central bank rates. A country's price
for a source is the average of that source's newest month.

When more than one source prices the same good in the same country, they are compared, and the page says what was found:

- **Agrees:** independent sources are within the good's tolerance of each other.
- **Single source:** one source, or several that all copy the same collector.
- **Settled:** a statistics office's figure differs from a copy or a market survey, and the statistics office's figure is
  used, because in the countries both FAO and WFP cover, statistics offices' prices had a third of the errors.
- **Disputed:** independent sources differ and that can't be settled. Two governments never overrule each other.
- **Uneven:** a market survey's prices are too far apart from one market to the next, as happens in shortages.
- **Stale:** no source is recent enough.
- **Held:** a person checked the price and found it wrong (`data/reviews.ts`).

Figures read straight from a government, a regulator or the EU are always shown unless they are stale or held. Other
sources are shown only when they agree, stand alone or were settled, and their price is not unusually high or low. A price
that isn't shown stays on the page with the reason: hatched on the map, with its figure struck through in its panel.

## Sources

[`data/SOURCES.md`](data/SOURCES.md) lists every source. For each one it gives who runs it, what it covers, whether it may be
republished, and how it was checked against another organisation's figures. It also records the sources that were looked at
and rejected, including news reports, with the reasons.

`data/catalogue.ts` holds each source's licence, the credit it asks for and any notice it requires. The site shows these, and
`npm run check-data` refuses to write the site's data if a source has no entry there or a price has no link.

### Sites that turn away programs

New Zealand's Ministry of Business, Innovation and Employment (MBIE) and Statistics South Africa publish open data behind
firewalls that refuse programs. At the site owner's request, these are read through a real browser run without a window (`data/lib/browser.ts`).
It loads one page to pass the firewall's check, then downloads the file from inside that page. It uses one tab at a time and
caches files, so each site sees about one visit a day. The firewalls are the publishers' own choice and could change; if one
stops letting the browser through, that source fails and the run carries on. `data/SOURCES.md` records each site's licence
and robots.txt.

## The site

Each price on the map has a panel. It shows the price in dollars and as published, the date, who collected it, the dataset
and licence, and how the sources compare. It also lists the figures the price was averaged from, exactly as published, with
the last 6 months of each and a link to where it was read.

Other features:

- a sortable, searchable table of every country;
- keyboard use throughout;
- dark mode;
- links that keep the chosen good and country, such as `#rice/KEN`.

The map uses five shades of one blue, each holding about a fifth of the countries, from cheapest to dearest. Grey means no
current price.

## Project layout

```
data/
  check.ts          the pipeline: loads every source, compares them, writes data/out/
  check-run.ts      says whether a run is fit to publish (the rules are in lib/guard.ts)
  check-links.ts    checks every link the site shows
  catalogue.ts      each source's name, licence, credit and caveats
  goods.ts          the goods, their standard units and how product names are matched
  reviews.ts        prices a person checked and held back, with the reason
  SOURCES.md        where the prices come from, and what was rejected
  sources/          one reader per publisher or country
  lib/              analysis, unit and currency conversion, and readers for CSV, XLSX, ZIP, PDF, PX-Web and JSON-stat
  out/              the latest run: site.json, latest.json, report.md (what was found) and gaps.md (what is missing)
site/
  index.html, app.ts, styles.css    the page
  build.ts          writes dist/index.html with the data inside
  make-world.ts     makes world.json, the country shapes (Natural Earth, Equal Earth projection)
```

Downloads are cached in `.cache/`, so a second run the same day is quick. `.cache/` and `dist/` are not committed.

## Credits

The prices belong to their publishers and are used under the licences listed in `data/SOURCES.md`. The site shows each
publisher's required credit. Country shapes are from [Natural Earth](https://www.naturalearthdata.com/), which is public
domain.
