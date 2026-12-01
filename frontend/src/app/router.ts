// The app's pages, put together from each context's routes.
import { createRouter, createWebHistory } from 'vue-router';
import { spaceBoardRoutes } from '@/presentation/boards/routes';
import { spaceDocumentRoutes } from '@/presentation/documents/routes';
import { isSetupNeeded, isSignedIn } from '@/application/identity';
import { identityOrgRoutes, identityRoutes } from '@/presentation/identity/routes';
import { issueRoutes, spaceIssueRoutes } from '@/presentation/issues/routes';
import { memoryRoutes } from '@/presentation/memory/routes';
import { projectRoutes } from '@/presentation/projects/routes';
import { spaceRoutes } from '@/presentation/spaces/routes';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    ...identityRoutes,
    {
      path: '/:org',
      component: () => import('./layout/AppShell.vue'),
      props: true,
      children: [
        ...issueRoutes,
        ...spaceRoutes,
        ...projectRoutes,
        ...memoryRoutes,
        ...identityOrgRoutes,
        {
          path: 'settings',
          component: () => import('./settings/OrgSettingsView.vue'),
          props: true,
        },
        {
          path: 'spaces/:space',
          component: () => import('./spaces/SpaceLayout.vue'),
          props: true,
          children: [
            ...spaceIssueRoutes,
            ...spaceBoardRoutes,
            ...spaceDocumentRoutes,
            {
              path: 'settings',
              component: () => import('./spaces/SpaceSettingsView.vue'),
              props: true,
            },
          ],
        },
      ],
    },
  ],
});

router.beforeEach(async (to) => {
  // A new install opens on its welcome screen until someone sets it up. Asked
  // even with a saved session: one kept from before a reset is dead.
  if (to.path !== '/setup' && (await isSetupNeeded())) return '/setup';
  if (!to.meta.public && !isSignedIn()) return { path: '/login', query: { next: to.fullPath } };
});
