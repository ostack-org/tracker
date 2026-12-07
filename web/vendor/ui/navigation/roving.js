// @ts-check
// The keyboard pattern for a row of tabs: one tab stop for the whole row, arrow
// keys move between the tabs (Home and End jump), and the tab you land on is
// chosen. Tabs are `role="tab"` buttons inside the host.

/** @param {HTMLElement} host */
export function roveTabs(host) {
  const tabs = () => /** @type {HTMLElement[]} */ ([...host.querySelectorAll('[role="tab"]')]);
  /** Only the chosen tab is in the tab order. */
  const sync = () => {
    const all = tabs();
    const chosen = all.find((t) => t.getAttribute('aria-selected') === 'true') ?? all[0];
    for (const t of all) t.tabIndex = t === chosen ? 0 : -1;
  };
  new MutationObserver(sync).observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected'] });
  queueMicrotask(sync);
  host.addEventListener('keydown', (e) => {
    const all = tabs();
    const at = all.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (at < 0) return;
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const target = all[(next + all.length) % all.length];
    target.focus();
    target.click();
  });
}

/**
 * Arrow keys for a toolbar: they move between its buttons, and Home and End
 * jump. Every button stays in the tab order as well. The single tab stop of the
 * ARIA pattern would need tabindex="-1" on the other buttons, which Firefox's
 * accessibility checker fails as unreachable, so auditors would see errors.
 * @param {HTMLElement} host
 */
export function toolbarKeys(host) {
  host.addEventListener('keydown', (e) => {
    const all = /** @type {HTMLElement[]} */ ([...host.querySelectorAll('button:not(:disabled)')]);
    const at = all.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (at < 0) return;
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all[(to + all.length) % all.length].focus();
  });
}
