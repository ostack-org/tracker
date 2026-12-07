// @ts-check
// The Documents tab, loaded when first visited.

/** Under /:org/spaces/:space. @type {import('@ostack/core/router/match.js').RouteRecord[]} */
export const spaceDocumentRoutes = [
  { path: 'docs', tag: 'docs-page', load: () => import('./docs-page.js') },
  { path: 'docs/:doc', tag: 'docs-page', load: () => import('./docs-page.js') },
];
