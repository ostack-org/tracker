// A thin fetch wrapper: JSON in and out, bearer tokens, one refresh on 401.

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

interface Tokens { access_token: string; refresh_token: string }

const KEY = 'tokens'
let tokens: Tokens | null = read()
const listeners = new Set<(signedIn: boolean) => void>()

function read(): Tokens | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}

export function setTokens(t: Tokens | null) {
  tokens = t
  try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY) } catch { /* private mode */ }
  listeners.forEach((f) => f(!!t))
}
export const signedIn = () => !!tokens
export const onAuthChange = (f: (signedIn: boolean) => void) => listeners.add(f)

let refreshing: Promise<boolean> | null = null
function refresh(): Promise<boolean> {
  if (!tokens) return Promise.resolve(false)
  refreshing ??= fetch('/v1/auth/refresh', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: tokens.refresh_token }),
  }).then(async (r) => {
    if (!r.ok) { setTokens(null); return false }
    setTokens(await r.json()); return true
  }).catch(() => false).finally(() => { refreshing = null })
  return refreshing
}

export async function api<T = unknown>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
  const headers: Record<string, string> = {}
  if (tokens) headers.Authorization = `Bearer ${tokens.access_token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const r = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  if (r.status === 401 && retry && tokens && await refresh()) return api(method, path, body, false)
  if (!r.ok) {
    let msg = r.statusText
    try { msg = (await r.json()).error ?? msg } catch { /* not JSON */ }
    throw new ApiError(r.status, msg)
  }
  return (r.status === 204 ? undefined : await r.json()) as T
}

export const get = <T>(path: string) => api<T>('GET', path)
export const post = <T>(path: string, body?: unknown) => api<T>('POST', path, body ?? {})
export const patch = <T>(path: string, body: unknown) => api<T>('PATCH', path, body)
export const put = <T>(path: string, body?: unknown) => api<T>('PUT', path, body ?? {})
export const del = (path: string) => api<void>('DELETE', path)
