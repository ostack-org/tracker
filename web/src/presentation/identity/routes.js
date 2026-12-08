// @ts-check
// The pages of identity, loaded when first visited.

/** @typedef {import('@ostack/core/router/match.js').RouteRecord} RouteRecord */

/** Pages outside any organization. @type {RouteRecord[]} */
export const identityRoutes = [
  { path: '/login', tag: 'login-page', load: () => import('./login-page.js'), meta: { public: true } },
  { path: '/setup', tag: 'setup-page', load: () => import('./setup-page.js'), meta: { public: true } },
  { path: '/start', tag: 'setup-page', load: () => import('./setup-page.js'), meta: { public: true } },
  { path: '/join/:token', tag: 'join-page', load: () => import('./join-page.js'), meta: { public: true } },
  { path: '/', tag: 'choose-org-page', load: () => import('./choose-org-page.js') },
];

/** Under /:org. @type {RouteRecord[]} */
export const identityOrgRoutes = [
  {
    path: 'settings/account',
    tag: 'account-settings-page',
    load: () => import('./settings/account-settings-page.js'),
  },
];
