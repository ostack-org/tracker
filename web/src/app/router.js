// @ts-check
// The app's pages, put together from each context's routes.
import { isSetupNeeded, isSignedIn, isSignupOpen } from '@/application/identity/index.js';
import { identityOrgRoutes, identityRoutes } from '@/presentation/identity/routes.js';
import { issueRoutes, spaceIssueRoutes } from '@/presentation/issues/routes.js';
import { projectRoutes } from '@/presentation/projects/routes.js';
import { spaceBoardRoutes } from '@/presentation/boards/routes.js';
import { spaceDocumentRoutes } from '@/presentation/documents/routes.js';
import { memoryRoutes } from '@/presentation/memory/routes.js';
import { spaceRoutes } from '@/presentation/spaces/routes.js';
import { landOnSpacesUntilMember } from './bootstrap/landing.js';

/** @typedef {import('@ostack/core/router/index.js').RouteRecord} RouteRecord */

/** @type {RouteRecord[]} */
export const routes = [
  { path: '/kit', tag: 'kit-page', load: () => import('./kit.js'), meta: { public: true } },
  ...identityRoutes,
  {
    path: '/:org',
    tag: 'app-shell',
    load: () => import('./layout/app-shell.js'),
    children: [
      ...issueRoutes,
      ...projectRoutes,
      ...memoryRoutes,
      ...spaceRoutes,
      ...identityOrgRoutes,
      { path: 'settings', tag: 'org-settings-page', load: () => import('./settings/org-settings-page.js') },
      {
        path: 'spaces/:space',
        tag: 'space-layout',
        load: () => import('./spaces/space-layout.js'),
        children: [
          ...spaceIssueRoutes,
          ...spaceBoardRoutes,
          ...spaceDocumentRoutes,
          {
            path: 'settings',
            tag: 'space-settings-page',
            load: () => import('./spaces/space-settings-page.js'),
          },
        ],
      },
    ],
  },
  { path: '/:path*', tag: 'not-found-page', load: () => import('./not-found-page.js'), meta: { public: true } },
];

/** @type {import('@ostack/core/router/index.js').Guard} */
export async function guard(to) {
  // A new install opens on its welcome screen until someone sets it up. Asked
  // even with a saved session: one kept from before a reset is dead.
  if (to.path !== '/setup' && (await isSetupNeeded())) return '/setup';
  if (!to.meta.public && !isSignedIn()) {
    // Where sign-up is open, the front door is getting started; a link to
    // anything else asks to log in and comes back to it.
    if (to.path === '/' && (await isSignupOpen())) return '/start';
    return `/login?next=${encodeURIComponent(to.fullPath)}`;
  }
  return landOnSpacesUntilMember(to);
}
