<script setup lang="ts">
import { PanelLeft } from 'lucide-vue-next';
import { UiButton } from '@/shared/ui';
import { OrgLogo } from '@/presentation/identity';
import GlobalSearch from './GlobalSearch.vue';
import ProfileMenu from './ProfileMenu.vue';
import SettingsMenu from './SettingsMenu.vue';

defineProps<{ org: string; orgName: string; orgLogo?: string | null }>();
const emit = defineEmits<{ toggleSidebar: [] }>();
</script>

<template>
  <header class="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
    <div class="flex min-w-0 items-center gap-1 md:w-64">
      <UiButton variant="subtle" icon aria-label="Toggle sidebar" @click="emit('toggleSidebar')"
        ><PanelLeft :size="18"
      /></UiButton>
      <RouterLink
        :to="`/${org}`"
        class="flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 hover:bg-hover"
      >
        <OrgLogo :logo="orgLogo" :size="24" /><span
          class="truncate text-lead font-semibold text-text"
          >{{ orgName }}</span
        >
      </RouterLink>
    </div>

    <div class="relative mx-auto flex min-w-0 flex-1 items-center gap-2 md:max-w-[780px]">
      <GlobalSearch :org="org" />
    </div>

    <div class="flex shrink-0 items-center justify-end gap-1 md:w-64">
      <SettingsMenu :org="org" />
      <ProfileMenu />
    </div>
  </header>
</template>
