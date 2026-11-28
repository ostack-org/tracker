import type { RouteRecordRaw } from 'vue-router';

/** Under /:org. */
export const memoryRoutes: RouteRecordRaw[] = [
  { path: 'memory', component: () => import('./MemoryView.vue'), props: true },
];
