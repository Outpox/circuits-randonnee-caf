import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The service worker is a plain script (public/sw.js): run it in a context and take its fetchTile. */
const SOURCE = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');

type Fetch = (req: unknown, init: { signal: AbortSignal }) => Promise<Response>;

function loadFetchTile(fetch: Fetch, onLine = true) {
  const ctx: Record<string, unknown> = {
    self: { addEventListener() {}, navigator: { onLine }, location: { origin: 'https://example.test' } },
    fetch,
    AbortController,
    Response,
    URL,
    // The fake clocks of the test.
    setTimeout,
    clearTimeout,
  };
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  return ctx.fetchTile as (req: unknown) => Promise<Response>;
}

/** A request that never gets an answer; it stops only when aborted. */
const hang: Fetch = (_req, { signal }) =>
  new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
const ok = () => Promise.resolve(new Response('tile', { status: 200 }));
const status = (code: number) => () => Promise.resolve(new Response('', { status: code }));

/** Follows a promise without awaiting it, so the test can move the clock. */
function track<T>(p: Promise<T>) {
  const state: { done: boolean; value?: T; error?: unknown } = { done: false };
  p.then(
    (value) => Object.assign(state, { done: true, value }),
    (error) => Object.assign(state, { done: true, error }),
  );
  return state;
}

describe('service worker: fetchTile', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns a normal answer with one request', async () => {
    const fetch = vi.fn(ok);
    const res = await loadFetchTile(fetch)('tile');
    expect(res.status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('stops a hung request after 3.5 s and tries again after a 0.25 s pause', async () => {
    const fetch = vi.fn<Fetch>().mockImplementationOnce(hang).mockImplementation(ok);
    const r = track(loadFetchTile(fetch)('tile'));
    await vi.advanceTimersByTimeAsync(3749);
    expect(r.done).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(r.done).toBe(true);
    expect(r.value?.status).toBe(200);
  });

  it('gives up after 3 hung tries, at 20.25 s', async () => {
    const fetch = vi.fn(hang);
    const r = track(loadFetchTile(fetch)('tile'));
    await vi.advanceTimersByTimeAsync(20249);
    expect(r.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.done).toBe(true);
    expect(r.error).toBeInstanceOf(Error);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('retries a server error (5xx, 429)', async () => {
    const fetch = vi.fn<Fetch>().mockImplementationOnce(status(503)).mockImplementationOnce(status(429)).mockImplementation(ok);
    const r = track(loadFetchTile(fetch)('tile'));
    await vi.advanceTimersByTimeAsync(750);
    expect(r.value?.status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('returns a 4xx answer at once: a retry would not change it', async () => {
    const fetch = vi.fn(status(404));
    const res = await loadFetchTile(fetch)('tile');
    expect(res.status).toBe(404);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not retry when the device is offline', async () => {
    const fetch = vi.fn(() => Promise.reject(new TypeError('offline')));
    await expect(loadFetchTile(fetch, false)('tile')).rejects.toThrow('offline');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
