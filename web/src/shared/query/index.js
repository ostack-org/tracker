// @ts-check
// A cache of server data, keyed by arrays such as ['space', org, key]. Every
// reader of a key shares one entry, one request and one value.
//
//   const spaces = query({ key: () => ['spaces', org()], fn: () => spacesApi.list(org()) });
//   spaces.data()          // undefined until loaded
//   invalidate(['spaces']) // refetches what is on screen, marks the rest stale
//
// Data stays fresh for staleTime; a stale entry is fetched again when a reader
// appears, when the window regains focus, or when it is invalidated. Entries
// nobody reads are dropped after gcTime. A fetched value keeps the parts that
// did not change identical to before, so each() keeps their rows.
import { batch, computed, effect, onCleanup, signal, untrack } from '../reactive/signals.js';

/**
 * @typedef {readonly unknown[]} QueryKey
 * @typedef {{ enabled: () => boolean, staleTime: number }} Reader
 */

/**
 * @template T
 * @typedef {object} Entry
 * @property {QueryKey} key
 * @property {string} hash
 * @property {import('../reactive/signals.js').Signal<T | undefined>} data
 * @property {import('../reactive/signals.js').Signal<unknown>} error
 * @property {import('../reactive/signals.js').Signal<boolean>} fetching
 * @property {number} updatedAt 0 until it first succeeds
 * @property {boolean} invalid
 * @property {((key: QueryKey) => Promise<T>) | null} fn
 * @property {boolean} [noRetry] a reader asked not to retry failures
 * @property {Promise<void> | null} request
 * @property {number} gen counts the times data was set, so an older read can tell it is stale
 * @property {Set<Reader>} readers
 * @property {ReturnType<typeof setTimeout> | undefined} gc
 */

const config = {
  staleTime: 0,
  gcTime: 300_000,
  /** @type {(failures: number, error: unknown) => boolean} */
  retry: (failures) => failures < 2,
  /** @type {(failures: number) => number} */
  retryDelay: (failures) => Math.min(1000 * 2 ** failures, 30_000),
};

/**
 * Sets the defaults, once at start-up.
 * @param {Partial<typeof config>} options
 */
export const configureQueries = (options) => void Object.assign(config, options);

/** @type {Map<string, Entry<any>>} */
const cache = new Map();

/** @param {unknown} v */
const isPlain = (v) =>
  typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype;

/**
 * The same text for equal keys, whatever the order of an object's fields.
 * @param {unknown} key
 */
export const hashKey = (key) =>
  JSON.stringify(key, (_, v) =>
    isPlain(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  );

/**
 * next, reusing every part of prev that is deeply equal to it.
 * @param {any} prev
 * @param {any} next
 * @returns {any}
 */
export function share(prev, next) {
  if (prev === next) return prev;
  const arrays = Array.isArray(prev) && Array.isArray(next);
  if (!arrays && !(isPlain(prev) && isPlain(next))) return next;
  const keys = Object.keys(next);
  const out = /** @type {any} */ (arrays ? [] : {});
  let same = keys.length === Object.keys(prev).length;
  for (const k of keys) {
    out[k] = share(prev[k], next[k]);
    if (out[k] !== prev[k] || !(k in prev)) same = false;
  }
  return same ? prev : out;
}

/**
 * @param {QueryKey} key
 * @param {QueryKey} prefix
 */
const startsWith = (key, prefix) => prefix.every((p, i) => hashKey(p) === hashKey(key[i]));

/**
 * @template T
 * @param {QueryKey} key
 * @returns {Entry<T>}
 */
function entryFor(key) {
  const hash = hashKey(key);
  let e = cache.get(hash);
  if (!e) {
    e = {
      key,
      hash,
      data: signal(undefined),
      error: signal(null),
      fetching: signal(false),
      updatedAt: 0,
      invalid: false,
      fn: null,
      request: null,
      gen: 0,
      readers: new Set(),
      gc: undefined,
    };
    cache.set(hash, e);
    scheduleGc(e);
  }
  return e;
}

/** @param {Entry<any>} e */
function scheduleGc(e) {
  clearTimeout(e.gc);
  if (e.readers.size) return;
  e.gc = setTimeout(() => {
    if (!e.readers.size && !e.request) cache.delete(e.hash);
  }, config.gcTime);
  // Node's test runner would otherwise wait for the timer.
  /** @type {any} */ (e.gc).unref?.();
}

/**
 * @param {Entry<any>} e
 * @param {number} staleTime
 */
const isStale = (e, staleTime) =>
  e.invalid || !e.updatedAt || Date.now() - e.updatedAt >= staleTime;

/**
 * Fetches an entry, sharing a request already under way. Never rejects; the
 * error is kept on the entry.
 * @param {Entry<any>} e
 * @returns {Promise<void>}
 */
function load(e) {
  if (e.request) return e.request;
  const fn = e.fn;
  if (!fn) return Promise.resolve();
  e.fetching.set(true);
  const gen = e.gen;
  const attempt = async () => {
    for (let failures = 0; ; failures++) {
      try {
        return await fn(e.key);
      } catch (error) {
        if (e.noRetry || !config.retry(failures, error)) throw error;
        await new Promise((r) => setTimeout(r, config.retryDelay(failures)));
      }
    }
  };
  e.request = attempt().then(
    (data) =>
      // Data set meanwhile is newer than this read: drop it.
      e.gen === gen &&
      batch(() => {
        e.updatedAt = Date.now();
        e.invalid = false;
        e.request = null;
        e.data.set(share(e.data.peek(), data));
        e.error.set(null);
        e.fetching.set(false);
      }),
    (error) =>
      e.gen === gen &&
      batch(() => {
        e.request = null;
        e.error.set(error);
        e.fetching.set(false);
      }),
  );
  return e.request;
}

/**
 * @template T
 * @typedef {object} QueryOptions
 * @property {() => QueryKey} key read reactively: a new key reads another entry
 * @property {(key: QueryKey) => Promise<T>} fn
 * @property {() => boolean} [enabled] while false the entry is read but not fetched
 * @property {number} [staleTime]
 * @property {boolean} [keepPrevious] show the last key's data while the new one loads
 * @property {(data: T | undefined) => number | false} [refetchInterval]
 * @property {boolean} [retry] false fails at once, as for a link that may be dead
 */

/**
 * @template T
 * @typedef {object} Query
 * @property {import('../reactive/signals.js').Computed<T | undefined>} data
 * @property {import('../reactive/signals.js').Computed<unknown>} error
 * @property {import('../reactive/signals.js').Computed<boolean>} loading fetching with nothing to show yet
 * @property {import('../reactive/signals.js').Computed<boolean>} fetching
 * @property {() => Promise<void>} refetch
 */

/**
 * Reads a key from the cache for as long as the current scope lives.
 * @template T
 * @param {QueryOptions<T>} options
 * @returns {Query<T>}
 */
export function query(options) {
  const current = signal(/** @type {Entry<T> | null} */ (null));
  const enabled = options.enabled ?? (() => true);
  const staleTime = options.staleTime ?? config.staleTime;

  effect(() => {
    const key = options.key();
    const on = enabled();
    untrack(() => {
      /** @type {Entry<T>} */
      const e = entryFor(key);
      e.fn = options.fn;
      e.noRetry = options.retry === false;
      /** @type {Reader} */
      const reader = { enabled, staleTime };
      e.readers.add(reader);
      clearTimeout(e.gc);
      current.set(e);
      if (on && isStale(e, staleTime)) load(e);
      onCleanup(() => {
        e.readers.delete(reader);
        scheduleGc(e);
      });
      if (on && options.refetchInterval) {
        const every = /** @type {NonNullable<typeof options.refetchInterval>} */ (
          options.refetchInterval
        );
        effect(() => {
          const ms = every(e.data());
          if (!ms) return;
          const timer = setInterval(() => load(e), ms);
          onCleanup(() => clearInterval(timer));
        });
      }
    });
  });

  /** @type {T | undefined} */
  let previous;
  const data = computed(() => {
    const value = current()?.data();
    if (value !== undefined) previous = value;
    return value === undefined && options.keepPrevious ? previous : value;
  });
  return {
    data,
    error: computed(() => current()?.error() ?? null),
    loading: computed(() => !!current()?.fetching() && data() === undefined),
    fetching: computed(() => current()?.fetching() ?? false),
    refetch: () => {
      const e = current.peek();
      return e ? load(e) : Promise.resolve();
    },
  };
}

/**
 * The data for a key outside a component: from the cache while fresh, fetched otherwise.
 * @template T
 * @param {{ key: QueryKey, fn: (key: QueryKey) => Promise<T>, staleTime?: number }} options
 * @returns {Promise<T>}
 */
export async function fetchQuery({ key, fn, staleTime = config.staleTime }) {
  /** @type {Entry<T>} */
  const e = entryFor(key);
  e.fn ??= fn;
  if (isStale(e, staleTime)) {
    const before = e.fn;
    e.fn = fn;
    await load(e);
    e.fn = before;
    if (e.error.peek()) throw e.error.peek();
  }
  return /** @type {T} */ (e.data.peek());
}

/**
 * The cached data for a key, if any.
 * @template T
 * @param {QueryKey} key
 * @returns {T | undefined}
 */
export const getQueryData = (key) => cache.get(hashKey(key))?.data.peek();

/**
 * Replaces the cached data for a key, such as after a save returned it.
 * @template T
 * @param {QueryKey} key
 * @param {T | ((old: T | undefined) => T)} value
 */
export function setQueryData(key, value) {
  /** @type {Entry<T>} */
  const e = entryFor(key);
  const next =
    typeof value === 'function'
      ? /** @type {(old: T | undefined) => T} */ (value)(e.data.peek())
      : value;
  // A read already under way started before this data and must not replace it.
  e.gen++;
  e.request = null;
  e.fetching.set(false);
  e.updatedAt = Date.now();
  e.invalid = false;
  e.data.set(share(e.data.peek(), next));
}

/**
 * Marks every entry under prefix stale and refetches those someone reads.
 * @param {QueryKey} prefix
 * @returns {Promise<void>}
 */
export async function invalidate(prefix) {
  const requests = [];
  for (const e of cache.values()) {
    if (!startsWith(e.key, prefix)) continue;
    e.invalid = true;
    if ([...e.readers].some((r) => r.enabled())) requests.push(load(e));
  }
  await Promise.all(requests);
}

/**
 * Drops every entry under prefix, such as on signing out.
 * @param {QueryKey} [prefix]
 */
export function removeQueries(prefix = []) {
  for (const e of [...cache.values()])
    if (startsWith(e.key, prefix)) {
      clearTimeout(e.gc);
      cache.delete(e.hash);
    }
}

/** Refetches the stale entries on screen, as the window regains focus. */
function refetchStale() {
  for (const e of cache.values())
    if ([...e.readers].some((r) => r.enabled() && isStale(e, r.staleTime))) load(e);
}
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refetchStale();
  });

/**
 * @template V, R
 * @typedef {object} Mutation
 * @property {(vars: V) => Promise<R | undefined>} mutate never rejects; the error is kept
 * @property {(vars: V) => Promise<R>} mutateAsync rejects on failure
 * @property {import('../reactive/signals.js').Signal<boolean>} pending
 * @property {import('../reactive/signals.js').Signal<unknown>} error
 * @property {() => void} reset
 */

/**
 * A write to the server, with its progress and error as signals.
 * @template V, R
 * @param {{ fn: (vars: V) => Promise<R>, onSuccess?: (result: R, vars: V) => unknown, onError?: (error: unknown, vars: V) => void, onSettled?: () => void }} options
 * @returns {Mutation<V, R>}
 */
export function mutation({ fn, onSuccess, onError, onSettled }) {
  const pending = signal(false);
  const error = signal(/** @type {unknown} */ (null));
  /** @param {V} vars */
  async function mutateAsync(vars) {
    batch(() => {
      pending.set(true);
      error.set(null);
    });
    try {
      const result = await fn(vars);
      await onSuccess?.(result, vars);
      return result;
    } catch (e) {
      error.set(e);
      onError?.(e, vars);
      throw e;
    } finally {
      pending.set(false);
      onSettled?.();
    }
  }
  return {
    mutateAsync,
    mutate: (vars) => mutateAsync(vars).catch(() => undefined),
    pending,
    error,
    reset: () => error.set(null),
  };
}
