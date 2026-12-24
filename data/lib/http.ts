import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

export const CACHE_DIR = join(import.meta.dirname, '..', '..', '.cache');
const USER_AGENT = 'world-goods-prices data check';

export interface FetchOptions {
  maxAgeHours?: number;
  timeoutMs?: number;
  method?: 'GET' | 'POST';
  body?: string;
  headers?: Record<string, string>;
  /** A key added to the address only when sending, so it never reaches the cache, error messages or reports. */
  secretQuery?: string;
  /** Throws if the answer is unusable, so that it isn't kept and used again. */
  check?: (data: Buffer) => void;
  /** How long to wait before trying again after a server error or a dropped connection; doubled each time. */
  retryDelayMs?: number;
}

/** Server errors and dropped connections often pass, so a request is tried this many times before it fails. */
const TRIES = 3;
const passing = (status: number) => status >= 500 || status === 429;

/** Downloads a URL, keeping a local copy so repeat runs do not hit the source again. */
export async function fetchCached(url: string, options: FetchOptions = {}): Promise<Buffer> {
  const { maxAgeHours = 20, timeoutMs = 60_000, method = 'GET', body, headers, secretQuery, check, retryDelayMs = 10_000 } = options;
  const file = join(CACHE_DIR, createHash('sha256').update(`${method} ${url} ${body ?? ''}`).digest('hex'));
  const age = await stat(file).then((s) => Date.now() - s.mtimeMs, () => Infinity);
  if (age < maxAgeHours * 3_600_000) return readFile(file);

  let response: Response;
  for (let attempt = 1; ; attempt++) {
    try {
      response = await fetch(secretQuery ? `${url}&${secretQuery}` : url, {
        method, body, headers: { 'User-Agent': USER_AGENT, ...headers }, signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok || !passing(response.status) || attempt === TRIES) break;
      await response.body?.cancel();
    } catch (error) {
      if (attempt === TRIES) throw error;
    }
    await sleep(retryDelayMs * 2 ** (attempt - 1));
  }
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  check?.(data);
  await writeSafely(file, data);
  return data;
}

/** Writes to a temporary name first, so an interrupted run never leaves a half-written file behind. */
export async function writeSafely(file: string, data: string | Buffer): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(`${file}.part`, data);
  await rename(`${file}.part`, file);
}

export async function fetchJson<T>(url: string, options?: FetchOptions): Promise<T> {
  return JSON.parse((await fetchCached(url, options)).toString('utf8')) as T;
}
