import type { RouteRecordRaw } from 'vue-router';

/** Under /:org/spaces/:space. */
export const spaceBoardRoutes: RouteRecordRaw[] = [
  { path: 'list', component: () => import('./ListView.vue'), props: true },
  { path: 'boards/:board', component: () => import('./board/BoardView.vue'), props: true },
  {
    path: 'boards/:board/backlog',
    component: () => import('./backlog/BacklogView.vue'),
    props: true,
  },
];
