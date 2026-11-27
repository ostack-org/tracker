import type { RouteRecordRaw } from 'vue-router';

const settings = () => import('./settings/SettingsView.vue');

/** Under /:org. */
export const issueRoutes: RouteRecordRaw[] = [
  { path: '', component: () => import('./views/ForYouView.vue'), props: true },
  { path: 'settings', component: settings, props: true },
];
/** Under /:org/spaces/:space. */
export const spaceIssueRoutes: RouteRecordRaw[] = [
  { path: '', component: () => import('./summary/SummaryView.vue'), props: true },
  { path: 'settings', component: settings, props: true },
];
