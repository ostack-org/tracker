// @ts-check
// What the parts of the work settings share: the settings of the work-settings
// element around them.

/**
 * @param {Element} el
 * @returns {import('@/application/issues/useWorkSettings.js').WorkSettings}
 */
export function useSettings(el) {
  const host = /** @type {(Element & { settings?: import('@/application/issues/useWorkSettings.js').WorkSettings }) | null} */ (
    el.closest('work-settings')
  );
  if (!host?.settings) throw new Error('This part belongs inside a work-settings: ');
  return host.settings;
}
