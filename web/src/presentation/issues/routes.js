// @ts-check
// The pages of issues, loaded when first visited. The organization's and a
// space's settings pages are put together by the app.

/** Under /:org. @type {import('@ostack/core/router/match.js').RouteRecord[]} */
export const issueRoutes = [{ path: '', tag: 'for-you-page', load: () => import('./views/for-you-page.js') }];

/** Under /:org/spaces/:space. @type {import('@ostack/core/router/match.js').RouteRecord[]} */
export const spaceIssueRoutes = [{ path: '', tag: 'summary-page', load: () => import('./summary/summary-page.js') }];
