// @ts-check
// What a sighted user gets from a page change without trying: a new title in
// the tab, and the view starting at the top. For a keyboard or screen reader
// user it has to be done: the document title (WCAG 2.4.2), focus moved into the
// new page's main region, and a polite announcement of where they are (4.1.3).
import { watch } from '@/shared/reactive/index.js';

const product = 'Syncroom';

/** @param {{ route: () => { path: string } | undefined }} router */
export function announcePages(router) {
  const live = document.createElement('div');
  live.className = 'sr-only';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  document.body.append(live);

  watch(
    () => router.route()?.path,
    (path, before) => {
      if (path === undefined) return;
      // The page and its heading render after the route changes: wait for them.
      const settle = (/** @type {number} */ tries) => {
        const main = document.querySelector('main');
        const heading = main?.querySelector('h1')?.textContent?.trim();
        if (!heading && tries > 0) return void setTimeout(() => settle(tries - 1), 100);
        const title = heading ? `${heading} · ${product}` : product;
        document.title = title;
        live.textContent = title;
        // Only a change of page moves focus; a query change (the open work item) must not.
        if (before !== undefined && main) {
          main.setAttribute('tabindex', '-1');
          main.focus({ preventScroll: true });
        }
      };
      settle(10);
    },
  );
}
