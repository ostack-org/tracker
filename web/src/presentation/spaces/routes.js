// @ts-check
// The pages of spaces, loaded when first visited. A single space's pages are
// put together by the app.

/** Under /:org. @type {import('@ostack/core/router/match.js').RouteRecord[]} */
export const spaceRoutes = [{ path: 'spaces', tag: 'spaces-page', load: () => import('./spaces-page.js') }];
