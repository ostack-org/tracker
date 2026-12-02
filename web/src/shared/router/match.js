// @ts-check
// Route matching, with no browser in sight. A route tree is flattened into the
// chains of records from the root to each record; a path matches the chain
// whose pattern fits it best: static segments beat :params, which beat a
// trailing :rest*, then the deeper chain, then the one defined first.

/**
 * @typedef {object} RouteRecord
 * @property {string} path relative to its parent unless it starts with '/'
 * @property {string} [tag] the custom element that renders it
 * @property {() => Promise<unknown>} [load] loads the module that defines tag
 * @property {RouteRecord[]} [children] rendered in this record's <router-outlet>
 * @property {Record<string, unknown>} [meta] merged down the chain
 * @property {string} [redirect] a path to go to instead
 */
/**
 * @typedef {{ kind: 'static', value: string } | { kind: 'param', name: string } | { kind: 'rest', name: string }} Segment
 * @typedef {{ chain: RouteRecord[], segments: Segment[], score: number, order: number }} Compiled
 * @typedef {{ chain: RouteRecord[], params: Record<string, string> }} Match
 */

/**
 * @param {string} base
 * @param {string} path
 */
const join = (base, path) =>
  path.startsWith('/') ? path : `${base.replace(/\/$/, '')}/${path}`.replace(/\/$/, '') || '/';

/**
 * @param {string} pattern
 * @returns {Segment[]}
 */
function parse(pattern) {
  return pattern
    .split('/')
    .filter(Boolean)
    .map((s) => {
      if (!s.startsWith(':')) return { kind: 'static', value: s };
      if (s.endsWith('*')) return { kind: 'rest', name: s.slice(1, -1) };
      return { kind: 'param', name: s.slice(1) };
    });
}

/** A trailing :rest* adds nothing, so it never beats a route that names the path, even '/'. @param {Segment} s */
const weight = (s) => (s.kind === 'static' ? 3 : s.kind === 'param' ? 2 : 0);

/**
 * @param {RouteRecord[]} routes
 * @returns {Compiled[]}
 */
export function compile(routes) {
  /** @type {Compiled[]} */
  const out = [];
  /**
   * @param {RouteRecord[]} records
   * @param {string} base
   * @param {RouteRecord[]} parents
   */
  const walk = (records, base, parents) => {
    for (const record of records) {
      const path = join(base, record.path);
      const chain = [...parents, record];
      const segments = parse(path);
      const score = segments.reduce((sum, s) => sum + weight(s), 0);
      out.push({ chain, segments, score, order: out.length });
      if (record.children) walk(record.children, path, chain);
    }
  };
  walk(routes, '', []);
  return out;
}

/**
 * @param {Segment[]} segments
 * @param {string[]} parts
 * @returns {Record<string, string> | null}
 */
function fit(segments, parts) {
  /** @type {Record<string, string>} */
  const params = {};
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (s.kind === 'rest') {
      params[s.name] = parts.slice(i).join('/');
      return params;
    }
    const part = parts[i];
    if (part === undefined) return null;
    if (s.kind === 'static') {
      if (s.value !== part) return null;
    } else params[s.name] = part;
  }
  return parts.length === segments.length ? params : null;
}

/**
 * The best chain for a path, with its params decoded.
 * @param {Compiled[]} table
 * @param {string} pathname
 * @returns {Match | null}
 */
export function match(table, pathname) {
  const parts = pathname
    .split('/')
    .filter(Boolean)
    .map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    });
  /** @type {(Match & { score: number, depth: number }) | null} */
  let best = null;
  for (const entry of table) {
    const params = fit(entry.segments, parts);
    if (!params) continue;
    const depth = entry.chain.length;
    if (!best || entry.score > best.score || (entry.score === best.score && depth > best.depth))
      best = { chain: entry.chain, params, score: entry.score, depth };
  }
  return best && { chain: best.chain, params: best.params };
}

/**
 * @param {string} search
 * @returns {Record<string, string>}
 */
export const parseQuery = (search) => Object.fromEntries(new URLSearchParams(search));

/**
 * A path with a query, leaving out empty values.
 * @param {string} path
 * @param {Record<string, string | number | null | undefined>} query
 */
export function withQuery(path, query) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v != null && v !== '') q.set(k, String(v));
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}
