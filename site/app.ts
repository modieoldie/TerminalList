/**
 * The site's browser code. The build strips its types (node:module stripTypeScriptTypes), so it may use only syntax that
 * can be erased: no enums, namespaces or parameter properties. Text from the data always goes in through textContent.
 */
import type { Figure } from '../data/lib/analyse.ts';
import type { SiteData, SitePrice, SiteSource } from '../data/lib/site.ts';
import type { SourceInfo } from '../data/catalogue.ts';
import type { GoodId, SourceId } from '../data/lib/types.ts';

interface Shape { iso3: string; name: string; d: string; dot?: [number, number] }
interface World { source: string; viewBox: string; shapes: Shape[] }

const data = JSON.parse(document.getElementById('site-data')!.textContent!) as SiteData;
const world = JSON.parse(document.getElementById('world-data')!.textContent!) as World;

const GROUPS: [string, GoodId[]][] = [
  ['Food', ['rice', 'wheat-flour', 'maize', 'sugar', 'cooking-oil', 'milk', 'eggs', 'potatoes', 'onions', 'tomatoes', 'beans', 'chicken', 'beef']],
  ['Fuel', ['petrol', 'diesel']],
  ['Home energy', ['electricity', 'natural-gas']],
];
const STEPS = 5;
const SVG = 'http://www.w3.org/2000/svg';

const state = {
  good: 'rice' as GoodId,
  country: null as string | null,
  includeHeld: false,
  sort: { key: 'price' as 'country' | 'price' | 'date' | 'source', up: false },
  filter: '',
};

// ------------------------------------------------------------------ helpers

type Child = Node | string | null | undefined | false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else node.setAttribute(key, value);
  }
  for (const child of children) if (child) node.append(child);
  return node;
}
const link = (href: string, text: string) => el('a', { href, rel: 'noopener', target: '_blank' }, text);
const goodOf = (id: GoodId) => data.goods.find((g) => g.id === id)!;
const sourceOf = (id: SourceId) => data.sources[id] as SourceInfo;
const countryName = (iso3: string) => data.countries[iso3] ?? iso3;
const shownSource = (p: SitePrice) => p.sources[p.headline];

const usd = (n: number) => `$${n.toFixed(n < 1 ? 3 : 2)}`;
/** For the legend: enough digits to tell its steps apart, no more. */
const short = (n: number) => n.toFixed(n < 0.1 ? 3 : 2);
const publisher = (s: SiteSource) => sourceOf(s.source)?.publisher ?? s.source;
function local(n: number, currency: string): string {
  const digits = n < 1 ? 3 : n < 100 ? 2 : 0;
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'code', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
  } catch {
    return `${n.toFixed(digits)} ${currency}`;
  }
}
const MONTH = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const DAY = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** Monthly figures are dated the 1st; anything else is a week or a day, so the day is shown too. */
const when = (date: string) => (date.endsWith('-01') ? MONTH : DAY).format(new Date(`${date}T00:00:00Z`));
const per = (unit: string) => `per ${unit}`;
const percent = (spread: number) => `${Math.round((spread - 1) * 100)}%`;
const linkLabel = (href: string) => {
  const url = new URL(href);
  const path = decodeURIComponent(url.pathname).replace(/\/$/, '');
  const tail = path.length > 42 ? `…${path.slice(-40)}` : path;
  return `${url.hostname.replace(/^www\./, '')}${tail}`;
};

// ------------------------------------------------------------------ what each verdict means

function status(p: SitePrice): { tone: 'ok' | 'warn' | 'none'; title: string; text: string } {
  const head = shownSource(p);
  const official = sourceOf(head.source)?.official;
  if (!p.shown) {
    const why: Record<string, string> = {
      'sources disagree': `Independent datasets differ by ${p.spread ? percent(p.spread) : 'too much'}, more than we accept for this good, and no statistics office settles it.`,
      'markets too far apart': 'The dearest market is far above the cheapest. For fuel that usually means shortages, with surveys recording street sellers rather than pump prices.',
      'exchange rate unreliable': 'Most goods here look several times dearer than anywhere else at the official exchange rate, which suggests the rate, not the prices, is wrong.',
      'unusually high or low': 'This price is more than four times above or below the world\'s middle price, which is usually a unit or currency error in a copy.',
    };
    const reason = p.reason ?? '';
    return {
      tone: 'warn', title: `Not on the map: ${reason}`,
      text: why[reason] ?? (reason.startsWith('checked by hand') ? 'A person compared it with another source and found it wrong.'
        : reason.startsWith('unchanged') ? 'Every market has repeated the same figure for months, so it was probably carried forward rather than collected again.'
          : 'It is older than we show for this good.'),
    };
  }
  if (p.verdict === 'agrees') return { tone: 'ok', title: 'Two independent datasets agree', text: `Collected by different organisations, within ${percent(p.spread!)} of each other.` };
  if (p.verdict === 'settled') {
    const others = p.sources.filter((s) => s !== head).map((s) => `${publisher(s)} (${usd(s.usd)})`).join(' and ');
    return { tone: 'ok', title: 'Datasets disagreed; the government figure is used', text: `${publisher(head)} (${usd(head.usd)}) is used over ${others}: a government's own figure is preferred to a copy or survey that differs from it.` };
  }
  if (p.verdict === 'disputed') {
    const allOfficial = p.sources.every((s) => sourceOf(s.source)?.official);
    const dates = [...new Set(p.sources.map((s) => when(s.date)))];
    const timing = dates.length > 1 ? ` They also cover different dates (${dates.join(' and ')}), so part of the gap may be the price moving.` : '';
    return {
      tone: 'warn', title: `Sources disagree by ${percent(p.spread!)}`,
      text: (allOfficial ? 'Each is a government\'s own figure, so neither overrules the other: the one we prefer for this good is shown. Compare them below.'
        : 'The government\'s own figure is shown, as it always is when current. A gap this wide suggests the other dataset measures a different product or place; compare them below.') + timing,
    };
  }
  return official
    ? { tone: 'ok', title: 'From the government\'s own figures', text: 'Read straight from a statistics office, ministry or regulator. No second independent source to compare it with yet.' }
    : { tone: 'none', title: 'One dataset', text: 'There is no second independent source to compare it with, so check the collector named below.' };
}

// ------------------------------------------------------------------ map

const mapBox = world.viewBox.split(' ').map(Number) as [number, number, number, number];
let view = [...mapBox] as [number, number, number, number];
const svg = document.createElementNS(SVG, 'svg');
const shapesByIso = new Map<string, SVGElement[]>();

function buildMap() {
  svg.setAttribute('viewBox', world.viewBox);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'World map of prices. The same figures are in the table below.');
  svg.innerHTML = `<defs><pattern id="held" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(45)">
    <rect id="held-bg" width="3" height="3"></rect><line id="held-line" x1="0" y1="0" x2="0" y2="3"></line></pattern></defs>`;
  const land = document.createElementNS(SVG, 'g');
  const dots = document.createElementNS(SVG, 'g');
  for (const shape of world.shapes) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', shape.d);
    path.dataset.iso3 = shape.iso3;
    land.append(path);
    const list = shapesByIso.get(shape.iso3) ?? [];
    list.push(path);
    if (shape.dot) {
      const dot = document.createElementNS(SVG, 'circle');
      dot.setAttribute('cx', String(shape.dot[0]));
      dot.setAttribute('cy', String(shape.dot[1]));
      dot.setAttribute('r', '2.4');
      dot.dataset.iso3 = shape.iso3;
      dots.append(dot);
      list.push(dot);
    }
    shapesByIso.set(shape.iso3, list);
  }
  svg.append(land, dots);
  document.getElementById('map')!.append(svg);
  wireMap();
}

/** Five steps of equal size: each holds about a fifth of the countries shown. */
function breaks(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  return Array.from({ length: STEPS - 1 }, (_, i) => sorted[Math.floor(((i + 1) * sorted.length) / STEPS)]);
}
let currentBreaks: number[] = [];
const stepOf = (value: number) => currentBreaks.filter((b) => value >= b).length;

function paintMap() {
  const prices = new Map((data.prices[state.good] ?? []).map((p) => [p.iso3, p]));
  const shown = [...prices.values()].filter((p) => p.shown);
  currentBreaks = breaks(shown.map((p) => shownSource(p).usd));
  for (const [iso3, nodes] of shapesByIso) {
    const p = prices.get(iso3);
    const kind = !p ? 'none' : p.shown ? `c${stepOf(shownSource(p).usd)}` : 'held';
    for (const node of nodes) {
      node.setAttribute('class', kind + (iso3 === state.country ? ' selected' : ''));
      if (iso3 === state.country) node.parentNode!.append(node); // so its outline is drawn on top
    }
  }
  paintLegend(shown, prices.size - shown.length);
}

function paintLegend(shown: SitePrice[], held: number) {
  const legend = document.getElementById('legend')!;
  legend.replaceChildren();
  if (!shown.length) return;
  const values = shown.map((p) => shownSource(p).usd).sort((a, b) => a - b);
  const edges = [values[0], ...currentBreaks, values.at(-1)!];
  const steps = el('div', { class: 'steps', role: 'list' });
  for (let i = 0; i < STEPS; i++) {
    const count = shown.filter((p) => stepOf(shownSource(p).usd) === i).length;
    if (!count) continue;
    const swatch = el('span', { class: 'swatch' });
    swatch.style.background = `var(--seq-${i + 1})`;
    steps.append(el('div', { class: 'step', role: 'listitem' }, swatch,
      el('span', { class: 'label' }, `$${short(edges[i])}–${short(edges[i + 1])}`)));
  }
  const total = Object.keys(data.countries).length;
  legend.append(
    steps,
    el('span', { class: 'key' }, el('span', { class: 'swatch held' }), `Held back (${held})`),
    el('span', { class: 'key' }, el('span', { class: 'swatch none' }), `No current price (${total - shown.length - held})`),
  );
}

function setView(next: [number, number, number, number]) {
  const [, , fullW, fullH] = mapBox;
  const w = Math.min(fullW, Math.max(fullW / 14, next[2]));
  const h = (w / fullW) * fullH;
  const x = Math.min(mapBox[0] + fullW - w, Math.max(mapBox[0], next[0]));
  const y = Math.min(mapBox[1] + fullH - h, Math.max(mapBox[1], next[1]));
  view = [x, y, w, h];
  svg.setAttribute('viewBox', view.join(' '));
  const zoom = fullW / w;
  for (const dot of svg.querySelectorAll('circle')) dot.setAttribute('r', String(2.4 / Math.sqrt(zoom)));
}
function zoomAt(factor: number, cx = view[0] + view[2] / 2, cy = view[1] + view[3] / 2) {
  const w = view[2] / factor, h = view[3] / factor;
  setView([cx - ((cx - view[0]) / view[2]) * w, cy - ((cy - view[1]) / view[3]) * h, w, h]);
}
const toMap = (event: { clientX: number; clientY: number }) => {
  const r = svg.getBoundingClientRect();
  return [view[0] + ((event.clientX - r.left) / r.width) * view[2], view[1] + ((event.clientY - r.top) / r.height) * view[3]];
};

function wireMap() {
  const tooltip = document.getElementById('tooltip')!;
  let hovered: string | null = null;
  let drag: { x: number; y: number; view: typeof view; moved: boolean } | null = null;
  const hover = (iso3: string | null) => {
    if (hovered === iso3) return;
    for (const n of shapesByIso.get(hovered ?? '') ?? []) n.classList.remove('hover');
    hovered = iso3;
    for (const n of shapesByIso.get(iso3 ?? '') ?? []) n.classList.add('hover');
  };
  svg.addEventListener('pointermove', (event) => {
    if (drag) {
      const r = svg.getBoundingClientRect();
      const dx = ((event.clientX - drag.x) / r.width) * view[2], dy = ((event.clientY - drag.y) / r.height) * view[3];
      if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 4) drag.moved = true;
      if (drag.moved) { svg.classList.add('dragging'); setView([drag.view[0] - dx, drag.view[1] - dy, drag.view[2], drag.view[3]]); }
      tooltip.hidden = true;
      return;
    }
    const iso3 = (event.target as SVGElement).dataset?.iso3 ?? null;
    hover(iso3);
    if (!iso3) { tooltip.hidden = true; return; }
    tooltip.replaceChildren(...tooltipContent(iso3));
    tooltip.hidden = false;
    const x = Math.min(event.clientX + 14, window.innerWidth - tooltip.offsetWidth - 8);
    const y = event.clientY + 16 + tooltip.offsetHeight > window.innerHeight ? event.clientY - tooltip.offsetHeight - 10 : event.clientY + 16;
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  });
  svg.addEventListener('pointerleave', () => { hover(null); tooltip.hidden = true; });
  svg.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX, y: event.clientY, view: [...view] as typeof view, moved: false };
    svg.setPointerCapture(event.pointerId);
  });
  svg.addEventListener('pointerup', (event) => {
    const wasDrag = drag?.moved;
    drag = null;
    svg.classList.remove('dragging');
    if (wasDrag) return;
    const target = document.elementFromPoint(event.clientX, event.clientY) as SVGElement | null;
    const iso3 = target?.dataset?.iso3;
    if (iso3) select(iso3);
  });
  svg.addEventListener('wheel', (event) => {
    event.preventDefault();
    const [x, y] = toMap(event);
    zoomAt(event.deltaY < 0 ? 1.25 : 0.8, x, y);
  }, { passive: false });
  document.getElementById('zoom-in')!.addEventListener('click', () => zoomAt(1.5));
  document.getElementById('zoom-out')!.addEventListener('click', () => zoomAt(1 / 1.5));
  document.getElementById('zoom-reset')!.addEventListener('click', () => setView([...mapBox]));
}

function tooltipContent(iso3: string): Node[] {
  const p = data.prices[state.good]?.find((x) => x.iso3 === iso3);
  const good = goodOf(state.good);
  const name = el('strong', {}, countryName(iso3));
  if (!p) return [name, el('span', { class: 'fine' }, 'No current price from our sources')];
  const s = shownSource(p);
  if (!p.shown) return [name, el('span', { class: 'fine' }, `Held back: ${p.reason}`)];
  return [name, el('span', { class: 'v' }, `${usd(s.usd)} ${per(good.unit)}`), el('br'),
    el('span', { class: 'fine' }, `${sourceOf(s.source)?.publisher ?? s.source} · ${when(s.date)}`)];
}

// ------------------------------------------------------------------ goods picker

function buildGoods() {
  const nav = document.getElementById('goods')!;
  for (const [group, ids] of GROUPS) {
    const set = el('fieldset', {}, el('legend', {}, group));
    for (const id of ids) {
      const good = data.goods.find((g) => g.id === id);
      if (!good) continue;
      const count = (data.prices[id] ?? []).filter((p) => p.shown).length;
      const button = el('button', { type: 'button', 'data-good': id, 'aria-pressed': 'false', title: `${count} countries` }, good.name.replace(' (household)', ''), el('small', {}, String(count)));
      button.addEventListener('click', () => { state.good = id; render(); });
      set.append(button);
    }
    nav.append(set);
  }
}

// ------------------------------------------------------------------ country panel

/** A published figure with every digit the source gave, so it can be found unchanged at the source. */
const exact = (n: number, currency: string) => `${currency} ${n.toLocaleString('en', { maximumFractionDigits: 4 })}`;
/** A figure in what it was published in: the currency, or a part of it such as cents. */
const asPublished = (n: number, f: Figure, currency: string) =>
  f.quotedIn ? `${n.toLocaleString('en', { maximumFractionDigits: 4 })} ${f.quotedIn}` : exact(n, currency);
const isFaoSeries = (href: string) => new URL(href).hostname === 'fpma.fao.org' && href.includes('uuid__in=');

/** The months a figure's history covers, oldest first, ending with the figure's own month. */
function monthsUpTo(date: string, count: number): string[] {
  const [y, m] = date.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const back = count - 1 - i, month = ((m - 1 - back) % 12 + 12) % 12, year = y + Math.floor((m - 1 - back) / 12);
    return `${year}-${String(month + 1).padStart(2, '0')}-01`;
  });
}

function figureItem(f: Figure, currency: string, ownLink: boolean): HTMLElement {
  const place = /national average/i.test(f.market) || !f.market ? 'National figure' : f.market;
  const months = monthsUpTo(f.date, f.history.length);
  const history = el('details', {},
    el('summary', {}, `Last ${f.history.length} months`),
    el('p', { class: 'fine' }, '— means no figure for that month in the data we read.'),
    el('table', { class: 'history' }, el('tbody', {}, ...months.map((month, i) => el('tr', {},
      el('th', { scope: 'row' }, when(month)),
      el('td', { class: 'num' }, f.history[i] === null ? '—' : asPublished(f.history[i]!, f, currency)))))));
  const where = ownLink
    ? el('div', {}, link(f.url, isFaoSeries(f.url) ? 'FAO\'s own data for this series' : linkLabel(f.url)),
      isFaoSeries(f.url) ? el('span', { class: 'fine' }, ' (raw data, the same months as above)') : null)
    : null;
  return el('li', {},
    el('div', {}, el('strong', {}, place), ` · ${f.variety}`),
    el('div', {}, `${asPublished(f.quoted, f, currency)}${f.unit ? ` per ${f.unit}` : ''} · ${when(f.date)} · collected by ${f.origin}`),
    history, where);
}

/** The figures a price was averaged from. When they all sit in one table or file, its link is given once. */
function figureList(s: SiteSource): Child[] {
  const urls = new Set(s.figures.map((f) => f.url));
  const one = urls.size === 1 ? [...urls][0] : null;
  const total = s.figures.length + s.moreFigures;
  return [
    el('strong', {}, total > s.figures.length ? `Figures we read: ${s.figures.length} of ${total}, including the cheapest and dearest` : 'Figures we read'),
    el('p', { class: 'fine' }, 'Exactly as published, before our conversion to a standard unit and to dollars.'),
    el('ul', { class: 'figures' }, ...s.figures.map((f) => figureItem(f, s.currency, !one))),
    one ? el('p', {}, 'Check them at: ', link(one, linkLabel(one))) : null,
  ];
}

function sourceBlock(s: SiteSource, good: { unit: string }, shown: boolean): HTMLElement {
  const info = sourceOf(s.source);
  const range = s.prices > 1 && s.high > s.low ? `${local(s.low, s.currency)} to ${local(s.high, s.currency)}` : null;
  const block = el('div', { class: 'source' },
    el('h3', {}, info?.publisher ?? s.source, el('span', { class: `tag${shown ? ' shown' : ''}` }, shown ? 'Shown' : 'Also found')),
    el('dl', {},
      el('dt', {}, 'Price'), el('dd', {}, `${usd(s.usd)} ${per(good.unit)} (${local(s.price, s.currency)})`),
      el('dt', {}, 'Date'), el('dd', {}, when(s.date) + (s.unchangedSince ? `; unchanged since ${when(s.unchangedSince)}` : '')),
      el('dt', {}, 'Collected by'), el('dd', {}, s.origins.join('; ')),
      el('dt', {}, 'What'), el('dd', {}, s.varieties.slice(0, 4).join('; ') + (s.varieties.length > 4 ? ` and ${s.varieties.length - 4} more` : '')),
      el('dt', {}, 'Averaged'), el('dd', {}, s.prices === 1 ? 'One national figure' : `${s.prices} markets, shops or regions${range ? `, ${range}` : ''}`),
      el('dt', {}, 'Dataset'), el('dd', {}, info ? link(info.home, info.name) : s.source),
      el('dt', {}, 'Licence'), el('dd', {}, info ? link(info.licenceUrl, info.licence) : '-'),
    ),
    ...figureList(s),
    el('p', { class: 'fine' }, `Converted at ${s.rate.toLocaleString('en', { maximumSignificantDigits: 6 })} ${s.currency} to the dollar, the rate for ${when(s.date)} (Frankfurter, from central bank rates).`),
    info?.caveat ? el('p', { class: 'fine' }, `About this dataset: ${info.caveat}`) : null,
    info?.check ? el('p', { class: 'fine' }, `Our check: ${info.check}`) : null,
    info ? el('p', { class: 'fine' }, info.credit) : null,
  );
  return block;
}

function renderPanel() {
  const body = document.getElementById('panel-body')!;
  const good = goodOf(state.good);
  if (!state.country) {
    body.replaceChildren(el('div', { class: 'empty' },
      el('p', {}, 'Choose a country on the map, in the table, or by name above to see:'),
      el('ul', {}, el('li', {}, 'its price and what it was compared with'), el('li', {}, 'who collected it, and when'), el('li', {}, 'links to the exact table or file'), el('li', {}, 'why a price is held back, when it is'))));
    return;
  }
  const iso3 = state.country;
  const p = data.prices[state.good]?.find((x) => x.iso3 === iso3);
  const parts: Child[] = [el('h2', { id: 'panel-title' }, countryName(iso3)), el('p', { class: 'sub' }, good.name)];
  if (!p) {
    parts.push(el('div', { class: 'status none' }, el('strong', {}, 'No current price'), `None of our sources has a ${good.name.toLowerCase()} price for ${countryName(iso3)} from the last few months.`));
  } else {
    const s = shownSource(p);
    const st = status(p);
    parts.push(
      el('div', { class: `headline${p.shown ? '' : ' is-held'}` }, el('span', { class: 'big' }, usd(s.usd)), el('span', { class: 'per' }, per(good.unit)),
        el('div', { class: 'local' }, `${local(s.price, s.currency)} · ${when(s.date)} · ${sourceOf(s.source)?.publisher ?? s.source}`)),
      el('div', { class: `status ${st.tone}` }, el('strong', {}, st.title), st.text),
      ...[s, ...p.sources.filter((x) => x !== s)].map((x) => sourceBlock(x, good, x === s && p.shown)),
    );
  }
  const list = el('ul', {});
  for (const g of data.goods) {
    const q = data.prices[g.id]?.find((x) => x.iso3 === iso3);
    const value = !q ? 'no price' : q.shown ? `${usd(shownSource(q).usd)}/${g.unit}` : 'held back';
    const button = el('button', { type: 'button', ...(g.id === state.good && { 'aria-current': 'true' }) }, el('span', {}, g.name), el('span', { class: 'v' }, value));
    button.addEventListener('click', () => { state.good = g.id; render(); });
    list.append(el('li', {}, button));
  }
  parts.push(el('div', { class: 'others' }, el('h3', {}, `Everything we have for ${countryName(iso3)}`), list));
  body.replaceChildren(el('div', { class: 'country' }, ...parts));
}

// ------------------------------------------------------------------ table

function renderTable() {
  const good = goodOf(state.good);
  document.getElementById('table-title')!.textContent = `${good.name}: every country we have (US dollars ${per(good.unit)})`;
  const filter = state.filter.toLowerCase();
  const rows = (data.prices[state.good] ?? [])
    .filter((p) => (state.includeHeld || p.shown) && countryName(p.iso3).toLowerCase().includes(filter));
  const key = state.sort.key;
  const value = (p: SitePrice): string | number => key === 'country' ? countryName(p.iso3) : key === 'price' ? shownSource(p).usd
    : key === 'date' ? shownSource(p).date : sourceOf(shownSource(p).source)?.publisher ?? '';
  rows.sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    const order = typeof x === 'number' ? x - (y as number) : String(x).localeCompare(String(y));
    return state.sort.up ? order : -order;
  });
  const head = (label: string, k: typeof key, num = false) => {
    const button = el('button', { type: 'button' }, label + (key === k ? (state.sort.up ? ' ▲' : ' ▼') : ''));
    button.addEventListener('click', () => { state.sort = { key: k, up: key === k ? !state.sort.up : k !== 'price' }; renderTable(); });
    return el('th', { scope: 'col', class: num ? 'num' : '', 'aria-sort': key === k ? (state.sort.up ? 'ascending' : 'descending') : 'none' }, button);
  };
  const table = document.getElementById('table')!;
  const tbody = el('tbody');
  for (const p of rows) {
    const s = shownSource(p);
    const st = status(p);
    const row = el('tr', { class: p.shown ? '' : 'is-held', tabindex: '0' },
      el('td', {}, countryName(p.iso3)),
      el('td', { class: 'num' }, usd(s.usd)),
      el('td', { class: 'num' }, local(s.price, s.currency)),
      el('td', {}, when(s.date)),
      el('td', {}, sourceOf(s.source)?.publisher ?? s.source),
      el('td', {}, st.title),
    );
    const open = () => { select(p.iso3); document.getElementById('panel')!.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
    row.addEventListener('click', open);
    row.addEventListener('keydown', (event) => { if (event.key === 'Enter') open(); });
    tbody.append(row);
  }
  table.replaceChildren(
    el('caption', { class: 'sub' }, `${rows.length} countries${state.includeHeld ? ', including prices held back' : ''}. Select a row for its sources.`),
    el('thead', {}, el('tr', {}, head('Country', 'country'), head('US$', 'price', true), el('th', { scope: 'col', class: 'num' }, 'Local price'), head('Date', 'date'), head('Source', 'source'), el('th', { scope: 'col' }, 'Status'))),
    tbody,
  );
}

// ------------------------------------------------------------------ sources and notices

function buildSources() {
  document.getElementById('method')!.append(
    el('p', {}, 'Prices are national averages of shop (retail) prices, converted to US dollars at the exchange rate for each price\'s date. A dataset\'s newest month is used, averaged over its markets, unless the source publishes a national average.'),
    el('p', {}, 'A government\'s own statistics office, ministry or regulator is shown whenever its figure is current. Copies relayed by FAO and WFP must also pass checks against unit, currency and typing errors, and against each other.'),
    el('p', {}, 'Two datasets "agree" only if different organisations collected them and they share no identical figures. That is not proof: one office can feed both. Prices we hold back are kept, with the reason, so you can judge them yourself.'),
  );
  const list = document.getElementById('source-list')!;
  const entries = Object.entries(data.sources) as [SourceId, SourceInfo][];
  entries.sort((a, b) => Number(b[1].official) - Number(a[1].official) || a[1].publisher.localeCompare(b[1].publisher));
  for (const [id, info] of entries) {
    const count = Object.values(data.prices).flat().filter((p) => p!.shown && shownSource(p!).source === id).length;
    list.append(el('article', { class: 'source-card' },
      el('h3', {}, info.publisher),
      el('p', {}, link(info.home, info.name)),
      el('p', { class: 'fine' }, `${info.official ? 'Read straight from the government or agency' : 'Republished from collectors it names'} · ${count} prices shown`),
      el('p', {}, 'Licence: ', link(info.licenceUrl, info.licence)),
      info.caveat ? el('p', { class: 'fine' }, info.caveat) : null,
      el('p', { class: 'fine' }, `Our check: ${info.check ?? 'none yet against a different organisation.'}`),
    ));
  }
  const foot = document.getElementById('foot')!;
  const accessed = DAY.format(new Date(`${data.checked}T00:00:00Z`));
  for (const info of Object.values(data.sources)) if (info?.notice) foot.append(el('p', { class: 'notice' }, info.notice.replace('{date}', accessed)));
  // Each credit word for word, as its licence asks, with the date of the newest figures used (INSEE asks for it).
  const newest = new Map<SourceId, string>();
  for (const s of Object.values(data.prices).flat().flatMap((p) => p!.sources)) if (s.date > (newest.get(s.source) ?? '')) newest.set(s.source, s.date);
  foot.append(
    el('h3', {}, 'Credits'),
    el('ul', { class: 'credits' }, ...entries.map(([id, info]) => el("li", {}, info.credit, newest.has(id) ? ` · newest figures used: ${when(newest.get(id)!)}` : ""))),
    el('p', {}, 'Exchange rates: ', link('https://frankfurter.dev/', 'Frankfurter'), ', from central bank reference rates. Map: ', link('https://www.naturalearthdata.com/', 'Natural Earth'), ' (public domain), Equal Earth projection. Borders follow Natural Earth and imply no position on disputed territory.'),
    el('p', {}, link('site.json', 'Download every price, source and link as JSON'), `. Data checked on ${DAY.format(new Date(`${data.checked}T00:00:00Z`))}.`),
  );
  if (data.crude.length) foot.append(el('p', {}, `World crude oil benchmarks (World Bank Pink Sheet, US$ a barrel): ${data.crude.map((c) => `${c.name} $${c.price.toFixed(2)}`).join(', ')}, ${when(`${data.crude[0].month}-01`)}.`));
}

function buildFinder() {
  const options = document.getElementById('country-list')!;
  const names = Object.entries(data.countries).sort((a, b) => a[1].localeCompare(b[1]));
  for (const [, name] of names) options.append(el('option', { value: name }));
  const input = document.getElementById('find') as HTMLInputElement;
  input.addEventListener('change', () => {
    const match = names.find(([, name]) => name.toLowerCase() === input.value.trim().toLowerCase());
    if (match) { select(match[0]); input.value = ''; }
  });
}

// ------------------------------------------------------------------ state

function select(iso3: string) {
  state.country = iso3;
  render();
}

function render() {
  const good = goodOf(state.good);
  for (const b of document.querySelectorAll<HTMLButtonElement>('#goods button')) b.setAttribute('aria-pressed', String(b.dataset.good === state.good));
  const shown = (data.prices[state.good] ?? []).filter((p) => p.shown).length;
  document.getElementById('map-title')!.textContent = `${good.name}, US dollars ${per(good.unit)}`;
  document.getElementById('map-sub')!.textContent = `${shown} countries. Each shade holds about a fifth of them, from cheapest to dearest; the legend gives its prices.`;
  paintMap();
  renderPanel();
  renderTable();
  const hash = `#${state.good}${state.country ? `/${state.country}` : ''}`;
  if (location.hash !== hash) history.replaceState(null, '', hash);
}

function fromHash() {
  const [good, country] = location.hash.slice(1).split('/');
  if (data.goods.some((g) => g.id === good)) state.good = good as GoodId;
  state.country = country && data.countries[country] ? country : null;
}

const allPrices = Object.values(data.prices).flat();
document.getElementById('meta')!.textContent = `Checked ${DAY.format(new Date(`${data.checked}T00:00:00Z`))} · ${allPrices.filter((p) => p!.shown).length} prices shown in ${new Set(allPrices.filter((p) => p!.shown).map((p) => p!.iso3)).size} countries · ${Object.keys(data.sources).length} sources`;
document.getElementById('include-held')!.addEventListener('change', (event) => { state.includeHeld = (event.target as HTMLInputElement).checked; renderTable(); });
document.getElementById('filter')!.addEventListener('input', (event) => { state.filter = (event.target as HTMLInputElement).value; renderTable(); });
window.addEventListener('hashchange', () => { fromHash(); render(); });
buildGoods();
buildMap();
buildFinder();
buildSources();
fromHash();
render();
