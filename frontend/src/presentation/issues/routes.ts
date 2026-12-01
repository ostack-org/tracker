import type { RouteRecordRaw } from 'vue-router';

/** Under /:org. The organization's settings page is composed by the app. */
export const issueRoutes: RouteRecordRaw[] = [
  { path: '', component: () => import('./views/ForYouView.vue'), props: true },
];
/** Under /:org/spaces/:space. The space's settings page is composed by the app. */
export const spaceIssueRoutes: RouteRecordRaw[] = [
  { path: '', component: () => import('./summary/SummaryView.vue'), props: true },
];
