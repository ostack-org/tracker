import type { RouteRecordRaw } from 'vue-router';

/** Under /:org. A single space's pages are composed by the app. */
export const spaceRoutes: RouteRecordRaw[] = [
  { path: 'spaces', component: () => import('./SpacesView.vue'), props: true },
];
