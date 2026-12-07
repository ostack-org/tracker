// @ts-check
// The open work item lives in the issue query parameter, over any page.
import { navigate, useRoute, withQuery } from '@ostack/core/router/index.js';

/**
 * Where a work item opens, as a real link: keyboard users, screen readers and
 * "open in new tab" all need an anchor, and a clickable row alone offers none.
 * @param {string} key
 */
export function issueHref(key) {
  const r = useRoute().peek();
  return r ? withQuery(r.path, { ...r.query, issue: key }) + r.hash : location.pathname;
}

export function useIssueLink() {
  const route = useRoute();
  /** @param {string | undefined} issue */
  const at = (issue) => {
    const r = route.peek();
    if (!r) return location.pathname;
    return withQuery(r.path, { ...r.query, issue }) + r.hash;
  };
  return {
    /** @param {string} key */
    openIssue: (key) => navigate(at(key)),
    /** @param {string} key */
    swapIssue: (key) => navigate(at(key), { replace: true }),
    closeIssue: () => navigate(at(undefined), { replace: true }),
  };
}
