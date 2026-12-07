// @ts-check
// The memory page, loaded when first visited.

/** Under /:org. @type {import('@ostack/core/router/match.js').RouteRecord[]} */
export const memoryRoutes = [{ path: 'memory', tag: 'memory-page', load: () => import('./memory-page.js') }];
