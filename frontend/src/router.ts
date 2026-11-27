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
        { path: 'settings', component: () => import('@/views/SettingsView.vue'), props: true },
        { path: 'projects', component: () => import('@/views/ProjectsView.vue'), props: true },
        { path: 'projects/:id', component: () => import('@/views/ProjectView.vue'), props: true },
        { path: 'initiatives', component: () => import('@/views/InitiativesView.vue'), props: true },
        { path: 'initiatives/:id', component: () => import('@/views/InitiativeView.vue'), props: true },
        {
          path: 'spaces/:space', component: () => import('@/views/SpaceLayout.vue'), props: true,
          children: [
            { path: '', component: () => import('@/views/SummaryView.vue'), props: true },
            { path: 'list', component: () => import('@/views/ListView.vue'), props: true },
            { path: 'settings', component: () => import('@/views/SettingsView.vue'), props: true },
            { path: 'docs/:doc?', component: () => import('@/views/DocsView.vue'), props: true },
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
