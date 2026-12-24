/**
 * Fetches pages and files through a real browser (Edge or Chrome, run without a window) for the few publishers whose
 * websites turn away ordinary programs. The browser presents itself as a normal desktop browser, passes the site's
 * check by loading one of its pages, then downloads the file from inside that page, as a person's browser would.
 *
 * The site owner chose this for publishers whose data is open but whose firewalls refuse programs. Keep it gentle:
 * results are cached like fetchCached's, one tab is used at a time, and a site's terms of use are recorded in
 * SOURCES.md. Set BROWSER_PATH to use a browser this file doesn't know about.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { CACHE_DIR, writeSafely } from './http.ts';

const BROWSERS = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter((p): p is string => Boolean(p));
/** Kept between runs, so a site's check is passed once rather than on every run. */
const PROFILE = join(CACHE_DIR, 'browser-profile');
const PAGE_TIMEOUT_MS = 60_000;

let browser: { process: ChildProcess; port: number } | null = null;
let queue: Promise<unknown> = Promise.resolve();

async function start(): Promise<number> {
  if (browser) return browser.port;
  const path = BROWSERS.find((p) => existsSync(p));
  if (!path) throw new Error('No Edge or Chrome found for sites that refuse programs; set BROWSER_PATH');
  const port = 9400 + Math.floor(Math.random() * 400);
  const child = spawn(path, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--remote-debugging-port=${port}`, `--user-data-dir=${PROFILE}`, '--window-size=1366,900', 'about:blank'], { stdio: 'ignore' });
  child.unref();
  process.once('exit', () => child.kill());
  for (let i = 0; i < 60; i++) {
    try { await fetch(`http://127.0.0.1:${port}/json/version`); browser = { process: child, port }; return port; } catch { await sleep(250); }
  }
  child.kill();
  throw new Error('The browser did not start');
}

/** Closes the browser, so a finished run can exit. */
export function closeBrowser(): void {
  browser?.process.kill();
  browser = null;
}

interface Tab { send: <T = Record<string, unknown>>(method: string, params?: object) => Promise<T>; on: (method: string, listener: (params: any) => void) => void; close: () => Promise<void> }

async function openTab(): Promise<Tab> {
  const port = await start();
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()) as { id: string; webSocketDebuggerUrl: string };
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
  let id = 0;
  const waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  const listeners = new Map<string, ((params: any) => void)[]>();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data));
    if (message.id && waiting.has(message.id)) {
      const { resolve, reject } = waiting.get(message.id)!;
      waiting.delete(message.id);
      if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    } else if (message.method) for (const listener of listeners.get(message.method) ?? []) listener(message.params);
  });
  const tab: Tab = {
    send: (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; waiting.set(n, { resolve, reject }); socket.send(JSON.stringify({ id: n, method, params })); }),
    on: (method, listener) => listeners.set(method, [...(listeners.get(method) ?? []), listener]),
    close: async () => { socket.close(); await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {}); },
  };
  // Present as the same browser with a window: a headless browser names itself "Headless" in its user agent.
  const { userAgent } = await tab.send<{ userAgent: string }>('Browser.getVersion');
  await tab.send('Network.enable');
  await tab.send('Network.setUserAgentOverride', { userAgent: userAgent.replace('HeadlessChrome', 'Chrome').replace(/Headless(?=Edg)/, ''), acceptLanguage: 'en-GB,en;q=0.9' });
  await tab.send('Page.enable');
  await tab.send('Runtime.enable');
  return tab;
}

/** Loads a page and waits until the site's check has let it through: the page has settled and has real content. */
async function load(tab: Tab, url: string): Promise<number> {
  let status = 0;
  tab.on('Network.responseReceived', (p) => { if (p.type === 'Document') status = p.response.status; });
  await tab.send('Page.navigate', { url });
  const until = Date.now() + PAGE_TIMEOUT_MS;
  let [full, steady, lastSize] = [0, 0, -1];
  while (Date.now() < until) {
    await sleep(1000);
    const state = await tab.send<{ result: { value: { ready: string; size: number; challenge: boolean } } }>('Runtime.evaluate', {
      returnByValue: true,
      expression: `({ ready: document.readyState, size: document.body ? document.body.innerText.length : 0,
        challenge: !!document.querySelector('iframe[src*="_Incapsula_Resource"], #challenge-form, #cf-challenge-running') || /_Incapsula_Resource|challenge-platform/.test(document.documentElement.innerHTML.slice(0, 5000)) })`,
    }).catch(() => null);
    const v = state?.result.value;
    const ready = !!v && v.ready === 'complete' && !v.challenge;
    // A full page seen twice in a row, or a short one, such as robots.txt, whose text has stopped changing.
    full = ready && v.size > 200 ? full + 1 : 0;
    steady = ready && v.size > 0 && v.size === lastSize ? steady + 1 : 0;
    lastSize = ready ? v.size : -1;
    if (full >= 2 || steady >= 3) return status;
  }
  throw new Error(`${url} did not get past its site's check within ${PAGE_TIMEOUT_MS / 1000} s`);
}

/** Runs one browser job at a time, so a site never sees more than one of our tabs. */
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

async function cached(key: string, maxAgeHours: number, get: () => Promise<Buffer>): Promise<Buffer> {
  const file = join(CACHE_DIR, `browser-${createHash('sha256').update(key).digest('hex')}`);
  const age = await stat(file).then((s) => Date.now() - s.mtimeMs, () => Infinity);
  if (age < maxAgeHours * 3_600_000) return readFile(file);
  const data = await get();
  await writeSafely(file, data);
  return data;
}

/** A page's HTML after the site's check, and the status its server gave the browser. */
export function browserPage(url: string): Promise<{ status: number; html: string }> {
  return inTurn(async () => {
    const tab = await openTab();
    try {
      const status = await load(tab, url);
      const { result } = await tab.send<{ result: { value: string } }>('Runtime.evaluate', { expression: 'document.documentElement.outerHTML', returnByValue: true });
      return { status, html: result.value };
    } finally { await tab.close(); }
  });
}

/**
 * Downloads a file the way a person's browser would: first opens `via`, a page on the same site, to pass its check,
 * then fetches the file from inside that page, with the cookies the check left.
 */
export function browserFetch(url: string, via: string, maxAgeHours = 20): Promise<Buffer> {
  return cached(`GET ${url}`, maxAgeHours, () => inTurn(async () => {
    const tab = await openTab();
    try {
      await load(tab, via);
      const { result, exceptionDetails } = await tab.send<{ result: { value: string }; exceptionDetails?: { exception?: { description?: string } } }>('Runtime.evaluate', {
        awaitPromise: true, returnByValue: true,
        expression: `(async () => {
          const response = await fetch(${JSON.stringify(url)}, { credentials: 'include' });
          if (!response.ok) throw new Error('answered ' + response.status);
          const bytes = new Uint8Array(await response.arrayBuffer());
          let text = '';
          for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
          return btoa(text);
        })()`,
      });
      if (exceptionDetails) throw new Error(`${url}: ${exceptionDetails.exception?.description ?? 'download failed'}`);
      return Buffer.from(result.value, 'base64');
    } finally { await tab.close(); }
  }));
}
