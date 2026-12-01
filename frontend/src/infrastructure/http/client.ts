// A thin fetch wrapper: JSON in and out, bearer tokens, one refresh on 401.
import { ApiError } from '@/shared/domain/errors';
import { readStored, writeStored } from '@/shared/lib/storage';

export interface Tokens {
  access_token: string;
  refresh_token: string;
}

const KEY = 'tokens';
let tokens: Tokens | null = read();
const listeners = new Set<(signedIn: boolean) => void>();

function read(): Tokens | null {
  try {
    return JSON.parse(readStored(KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function setTokens(t: Tokens | null) {
  tokens = t;
  writeStored(KEY, t ? JSON.stringify(t) : null);
  listeners.forEach((f) => f(!!t));
}
export const signedIn = () => !!tokens;
export const onAuthChange = (f: (signedIn: boolean) => void) => listeners.add(f);

let refreshing: Promise<boolean> | null = null;
function refresh(): Promise<boolean> {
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

export async function api<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
  retry = true,
): Promise<T> {
  const headers: Record<string, string> = {};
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
  return (r.status === 204 ? undefined : await r.json()) as T;
}

/** A raw GET with the bearer token, refreshed once on 401, for streamed bodies. */
export async function authorizedGet(path: string, signal: AbortSignal): Promise<Response> {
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

export const get = <T>(path: string) => api<T>('GET', path);
export const post = <T = unknown>(path: string, body?: unknown) => api<T>('POST', path, body ?? {});
export const patch = <T = unknown>(path: string, body: unknown) => api<T>('PATCH', path, body);
export const put = <T = unknown>(path: string, body?: unknown) => api<T>('PUT', path, body ?? {});
export const del = (path: string) => api<void>('DELETE', path);

/** The root of an organization's resources. */
export const orgPath = (org: string) => `/v1/orgs/${org}`;
