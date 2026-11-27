import type { RouteRecordRaw } from 'vue-router';

/** Pages outside any organization. */
export const identityRoutes: RouteRecordRaw[] = [
  { path: '/login', component: () => import('./LoginView.vue'), meta: { public: true } },
  { path: '/', component: () => import('./ChooseOrgView.vue') },
];
