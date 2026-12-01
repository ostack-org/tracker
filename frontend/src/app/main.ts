import { VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import '@/shared/ui/styles/index.css';
import '@/shared/ui/theme/useTheme'; // applies the chosen theme at start
import App from './App.vue';
import { reloadOnStaleChunks } from './bootstrap/chunkReload';
import { subscribeModules } from './bootstrap/events';
import { landOnSpacesUntilMember } from './bootstrap/landing';
import { createQueryClient } from './bootstrap/queryClient';
import { router } from './router';

const queryClient = createQueryClient();
reloadOnStaleChunks(router);
landOnSpacesUntilMember(router, queryClient);
subscribeModules();

createApp(App).use(createPinia()).use(router).use(VueQueryPlugin, { queryClient }).mount('#app');
