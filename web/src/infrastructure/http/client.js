// @ts-check
// A thin fetch wrapper: JSON in and out, bearer tokens, one refresh on 401.
import { ApiError } from '@/shared/domain/errors.js';
import { readStored, writeStored } from '@ostack/ui/lib/storage.js';

/** @typedef {{ access_token: string, refresh_token: string }} Tokens */

const KEY = 'tokens';
/** @type {Tokens | null} */
let tokens = read();
/** @type {Set<(signedIn: boolean) => void>} */
const listeners = new Set();

/** @returns {Tokens | null} */
function read() {
  try {
    return JSON.parse(readStored(KEY) ?? 'null');
  } catch {
    return null;
  }
}

/** @param {Tokens | null} t */
export function setTokens(t) {
  tokens = t;
  writeStored(KEY, t ? JSON.stringify(t) : null);
  listeners.forEach((f) => f(!!t));
}
export const signedIn = () => !!tokens;
/** @param {(signedIn: boolean) => void} f */
export const onAuthChange = (f) => listeners.add(f);

/** @type {Promise<boolean> | null} */
let refreshing = null;
/** @returns {Promise<boolean>} */
function refresh() {
  if (!tokens) return Promise.resolve(false);
  refreshing ??= fetch('/v1/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: tokens.refresh_token }),
  })
    .then(async (r) => {
      if (!r.ok) {
        setTokens(null);
        return false;
      }
      setTokens(await r.json());
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/**
 * @template [T=unknown]
 * @param {string} method
 * @param {string} path
 * @param {unknown} [body]
 * @param {boolean} [retry]
 * @returns {Promise<T>}
 */
export async function api(method, path, body, retry = true) {
  /** @type {Record<string, string>} */
  const headers = {};
  if (tokens) headers.Authorization = `Bearer ${tokens.access_token}`;
  // A Blob (a file) goes as it is; anything else as JSON.
  const raw = body instanceof Blob;
  if (raw) headers['Content-Type'] = body.type || 'application/octet-stream';
  else if (body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(path, {
    method,
    headers,
    body: raw ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  if (r.status === 401 && retry && tokens && (await refresh()))
    return api(method, path, body, false);
  if (!r.ok) {
    let msg = r.statusText;
    try {
      msg = (await r.json()).error ?? msg;
    } catch {
      /* not JSON */
    }
    throw new ApiError(r.status, msg);
  }
  return r.status === 204 ? /** @type {T} */ (undefined) : await r.json();
}

/**
 * A raw GET with the bearer token, refreshed once on 401, for streamed bodies.
 * @param {string} path
 * @param {AbortSignal} signal
 * @returns {Promise<Response>}
 */
export async function authorizedGet(path, signal) {
  const send = () =>
    fetch(path, {
      headers: tokens ? { Authorization: `Bearer ${tokens.access_token}` } : {},
      signal,
    });
  let r = await send();
  if (r.status === 401 && tokens && (await refresh())) r = await send();
  if (!r.ok) throw new ApiError(r.status, r.statusText);
  return r;
}

/**
 * @template T
 * @param {string} path
 * @returns {Promise<T>}
 */
export const get = (path) => api('GET', path);
/**
 * @template [T=unknown]
 * @param {string} path
 * @param {unknown} [body]
 * @returns {Promise<T>}
 */
export const post = (path, body) => api('POST', path, body ?? {});
/**
 * @template [T=unknown]
 * @param {string} path
 * @param {unknown} body
 * @returns {Promise<T>}
 */
export const patch = (path, body) => api('PATCH', path, body);
/**
 * @template [T=unknown]
 * @param {string} path
 * @param {unknown} [body]
 * @returns {Promise<T>}
 */
export const put = (path, body) => api('PUT', path, body ?? {});
/**
 * @param {string} path
 * @returns {Promise<void>}
 */
export const del = (path) => api('DELETE', path);

/**
 * The root of an organization's resources.
 * @param {string} org
 */
export const orgPath = (org) => `/v1/orgs/${org}`;
