import type { RouteRecordRaw } from 'vue-router';

/** Under /:org. */
export const projectRoutes: RouteRecordRaw[] = [
  { path: 'projects', component: () => import('./list/ProjectsView.vue'), props: true },
  { path: 'projects/:id', component: () => import('./project/ProjectView.vue'), props: true },
  { path: 'initiatives', component: () => import('./list/InitiativesView.vue'), props: true },
  {
    path: 'initiatives/:id',
    component: () => import('./initiative/InitiativeView.vue'),
    props: true,
  },
];
