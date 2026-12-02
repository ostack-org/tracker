// @ts-check
// Client-side navigation on the History API. createRouter() takes the route
// tree; <router-outlet> renders the chain's elements, one level per nested
// outlet, giving each the route's params as properties. Clicks on same-origin
// links are taken over, so pages link with plain <a href>. An outlet given a
// .key function makes a new element whenever its key for the route changes,
// rather than handing the old one new params.
import { createRoot, effect, signal, untrack } from '../reactive/signals.js';
import { compile, match, parseQuery } from './match.js';

export { withQuery } from './match.js';

/**
 * @typedef {import('./match.js').RouteRecord} RouteRecord
 * @typedef {object} Route
 * @property {string} path
 * @property {string} fullPath path, query and hash
 * @property {Record<string, string>} params
 * @property {Record<string, string>} query
 * @property {string} hash
 * @property {RouteRecord[]} chain from the root down; empty when nothing matched
 * @property {Record<string, unknown>} meta the chain's meta, merged
 * @typedef {(to: Route) => boolean | string | void | Promise<boolean | string | void>} Guard
 *   false cancels, a string redirects
 * @typedef {{ replace?: boolean }} NavigateOptions
 * @typedef {(error: unknown, to: Route) => void} ErrorHandler
 *   a page's module failed to load; the navigation is dropped
 */

/**
 * @typedef {object} Router
 * @property {import('../reactive/signals.js').Signal<Route | null>} route
 * @property {(to: string, options?: NavigateOptions) => Promise<void>} navigate
 * @property {() => Promise<void>} start
 */

/** @type {Router | null} */
let active = null;

/**
 * @param {{ routes: RouteRecord[], guard?: Guard, onError?: ErrorHandler }} options
 * @returns {Router}
 */
export function createRouter({ routes, guard, onError }) {
  const table = compile(routes);
  const route = signal(/** @type {Route | null} */ (null));
  let token = 0;

  /** @param {URL} url @returns {Route} */
  function resolve(url) {
    const found = match(table, url.pathname);
    const chain = found?.chain ?? [];
    return {
      path: url.pathname,
      fullPath: url.pathname + url.search + url.hash,
      params: found?.params ?? {},
      query: parseQuery(url.search),
      hash: url.hash,
      chain,
      meta: Object.assign({}, ...chain.map((r) => r.meta ?? {})),
    };
  }

  /**
   * @param {string} to
   * @param {{ replace?: boolean, pop?: boolean, redirects?: number }} options
   */
  async function go(to, { replace = false, pop = false, redirects = 0 } = {}) {
    const mine = ++token;
    const target = resolve(new URL(to, location.href));
    const redirect = target.chain.at(-1)?.redirect;
    // A redirect takes the place of the navigation that led to it, pushing or replacing as it would.
    if (redirect && redirects < 10) return go(redirect, { replace, redirects: redirects + 1 });
    if (guard) {
      const verdict = await guard(target);
      if (mine !== token || verdict === false) return;
      if (typeof verdict === 'string' && verdict !== target.fullPath && redirects < 10)
        return go(verdict, { replace, redirects: redirects + 1 });
    }
    try {
      await Promise.all(target.chain.map((r) => r.load?.()));
    } catch (e) {
      if (mine !== token) return;
      if (onError) return onError(e, target);
      throw e;
    }
    if (mine !== token) return;
    const from = route.peek();
    if (!pop) {
      if (replace || !from) history.replaceState(null, '', target.fullPath);
      else if (target.fullPath !== from.fullPath) history.pushState(null, '', target.fullPath);
    }
    route.set(target);
    if (!pop && from && from.path !== target.path) scrollTo(0, 0);
  }

  /** @param {MouseEvent} e */
  function onClick(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!(a instanceof HTMLAnchorElement)) return;
    if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    if (a.origin !== location.origin || a.pathname.startsWith('/v1/')) return;
    e.preventDefault();
    go(a.pathname + a.search + a.hash);
  }

  const router = {
    route,
    /** @type {Router['navigate']} */
    navigate: (to, options) => go(to, { replace: options?.replace }),
    start() {
      addEventListener('popstate', () => go(location.href, { pop: true }));
      document.addEventListener('click', onClick);
      return go(location.href, { replace: true });
    },
  };
  active = router;
  return router;
}

/** @returns {Router} */
function current() {
  if (!active) throw new Error('no router has been created');
  return active;
}

/** The current route, as a signal. */
export const useRoute = () => current().route;

/**
 * Goes to a path.
 * @param {string} to
 * @param {NavigateOptions} [options]
 */
export const navigate = (to, options) => current().navigate(to, options);

/** Renders the element for its depth in the current route's chain. */
class RouterOutlet extends HTMLElement {
  /** @type {(() => void) | null} */
  #dispose = null;
  /** @type {RouteRecord | null} */
  #record = null;
  /** @type {HTMLElement | null} */
  #view = null;
  /** @type {unknown} */
  #key = undefined;
  /** @type {((route: Route) => unknown) | null} */
  key = null;

  connectedCallback() {
    if (this.#dispose) return;
    let depth = 0;
    for (let p = this.parentElement; p; p = p.parentElement) if (p.localName === 'router-outlet') depth++;
    this.#dispose = createRoot((dispose) => {
      effect(() => {
        const r = current().route();
        untrack(() => this.#show(r, depth));
      });
      return dispose;
    });
  }

  disconnectedCallback() {
    queueMicrotask(() => {
      if (this.isConnected || !this.#dispose) return;
      this.#dispose();
      this.#dispose = null;
      this.#record = null;
      this.#view = null;
      this.replaceChildren();
    });
  }

  /**
   * @param {Route | null} r
   * @param {number} depth
   */
  #show(r, depth) {
    const record = r?.chain.filter((c) => c.tag)[depth] ?? null;
    if (!r || !record?.tag) {
      this.#record = null;
      this.#view = null;
      this.replaceChildren();
      return;
    }
    const key = this.key?.(r);
    if (record !== this.#record || key !== this.#key) {
      this.#record = record;
      this.#key = key;
      this.#view = document.createElement(record.tag);
      Object.assign(this.#view, r.params);
      this.replaceChildren(this.#view);
    } else Object.assign(/** @type {HTMLElement} */ (this.#view), r.params);
  }
}

if (!customElements.get('router-outlet')) customElements.define('router-outlet', RouterOutlet);
