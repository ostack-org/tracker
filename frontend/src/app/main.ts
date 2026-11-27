import { VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import '@/shared/ui/styles/index.css';
import '@/shared/ui/theme/useTheme'; // applies the chosen theme at start
import App from './App.vue';
import { reloadOnStaleChunks } from './bootstrap/chunkReload';
import { subscribeModules } from './bootstrap/events';
import { createQueryClient } from './bootstrap/queryClient';
import { router } from './router';

reloadOnStaleChunks(router);
subscribeModules();

createApp(App)
  .use(createPinia())
  .use(router)
  .use(VueQueryPlugin, { queryClient: createQueryClient() })
  .mount('#app');
