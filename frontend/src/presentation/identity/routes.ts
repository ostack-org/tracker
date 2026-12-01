import type { RouteRecordRaw } from 'vue-router';

/** Pages outside any organization. */
export const identityRoutes: RouteRecordRaw[] = [
  { path: '/login', component: () => import('./LoginView.vue'), meta: { public: true } },
  { path: '/setup', component: () => import('./SetupView.vue'), meta: { public: true } },
  {
    path: '/join/:token',
    component: () => import('./JoinView.vue'),
    props: true,
    meta: { public: true },
  },
  { path: '/', component: () => import('./ChooseOrgView.vue') },
];

/** Under /:org. */
export const identityOrgRoutes: RouteRecordRaw[] = [
  {
    path: 'settings/account',
    component: () => import('./settings/AccountSettingsView.vue'),
    props: true,
  },
];
