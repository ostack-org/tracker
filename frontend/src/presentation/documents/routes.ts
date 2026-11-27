import type { RouteRecordRaw } from 'vue-router';

/** Under /:org/spaces/:space. */
export const spaceDocumentRoutes: RouteRecordRaw[] = [
  { path: 'docs/:doc?', component: () => import('./DocsView.vue'), props: true },
];
