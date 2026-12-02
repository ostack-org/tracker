// @ts-check
// What the sidebar's rows and groups share: the docs-page around them.

/**
 * @typedef {object} DocsContext
 * @property {import('@/application/documents/useDocumentTree.js').DocumentTree} model
 * @property {ReturnType<typeof import('./use-doc-drag.js').useDocDrag>} drag
 * @property {() => string | undefined} current the open document
 * @property {() => string} path the path documents live under
 * @property {(group?: string | null) => void} newDoc
 */

/**
 * @param {Element} el
 * @returns {DocsContext}
 */
export function useDocs(el) {
  const host = /** @type {(Element & { context?: DocsContext }) | null} */ (el.closest('docs-page'));
  if (!host?.context) throw new Error('This part belongs inside a docs-page: ');
  return host.context;
}
