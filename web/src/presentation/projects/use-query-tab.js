// @ts-check
// A page's tab kept in the address (?tab=updates), so it can be linked to.
import { computed } from '@ostack/core/reactive/index.js';
import { navigate, useRoute, withQuery } from '@ostack/core/router/index.js';

/**
 * @template {string} T
 * @param {T[]} tabs the tabs, the first being the default
 * @param {string} [name] the query parameter
 */
export function useQueryTab(tabs, name = 'tab') {
  const route = useRoute();
  const tab = computed(() => /** @type {T} */ (tabs.find((t) => t === route()?.query[name]) ?? tabs[0]));
  /** @param {T} t */
  const set = (t) => {
    const r = /** @type {import('@ostack/core/router/index.js').Route} */ (route.peek());
    navigate(withQuery(r.path, { ...r.query, [name]: t === tabs[0] ? undefined : t }), { replace: true });
  };
  return { tab, set };
}
