import { createRouter, createWebHistory } from 'vue-router'
import { signedIn } from '@/api/client'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: () => import('@/views/LoginView.vue'), meta: { public: true } },
    { path: '/', component: () => import('@/views/HomeView.vue') },
    {
      path: '/:org', component: () => import('@/components/AppShell.vue'), props: true,
      children: [
        { path: '', component: () => import('@/views/ForYouView.vue'), props: true },
        { path: 'spaces', component: () => import('@/views/SpacesView.vue'), props: true },
        {
          path: 'spaces/:space', component: () => import('@/views/SpaceLayout.vue'), props: true,
          children: [
            { path: '', component: () => import('@/views/SummaryView.vue'), props: true },
            { path: 'list', component: () => import('@/views/ListView.vue'), props: true },
            { path: 'boards/:board', component: () => import('@/views/BoardView.vue'), props: true },
            { path: 'boards/:board/backlog', component: () => import('@/views/BacklogView.vue'), props: true },
          ],
        },
      ],
    },
  ],
})

router.beforeEach((to) => {
  if (!to.meta.public && !signedIn()) return { path: '/login', query: { next: to.fullPath } }
})
