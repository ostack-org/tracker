import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import './style.css'
import './lib/theme'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 10_000, retry: (n, e: any) => n < 2 && !(e?.status >= 400 && e?.status < 500) } },
})

// After a redeploy, an open tab still points at the previous build's chunk
// files, which no longer exist. When loading one fails, reload once into the
// new build at the page the user was going to (the flag stops a reload loop).
const reloadKey = 'chunk-reload'
function reloadInto(path: string) {
  try {
    if (sessionStorage.getItem(reloadKey) === path) return
    sessionStorage.setItem(reloadKey, path)
  } catch { /* storage blocked: reload anyway */ }
  location.assign(path)
}
router.onError((err, to) => {
  if (/dynamically imported module|Importing a module script failed|Failed to fetch/i.test(String(err?.message))) reloadInto(to.fullPath)
})
router.afterEach(() => { try { sessionStorage.removeItem(reloadKey) } catch { /* ignore */ } })

createApp(App).use(createPinia()).use(router).use(VueQueryPlugin, { queryClient }).mount('#app')
