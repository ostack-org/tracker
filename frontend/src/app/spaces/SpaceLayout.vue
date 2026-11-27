<script setup lang="ts">
// A space's header and view tabs, around the view that is open.
import { Ellipsis, Plus, Settings } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useBoards } from '@/application/boards';
import { canEditSpace } from '@/domain/spaces';
import { useSpace } from '@/application/spaces';
import { SpaceIcon } from '@/presentation/spaces';
import { UiButton, UiMenuItem, UiNavTabs, UiPageHeader, UiPopover } from '@/shared/ui';
import AddViewDialog from './AddViewDialog.vue';
import { spaceViews } from './spaceViews';

const props = defineProps<{ org: string; space: string }>();
const route = useRoute();
const space = useSpace(
  () => props.org,
  () => props.space,
);
const boards = useBoards(
  () => props.org,
  () => props.space,
);
const canEdit = computed(() => canEditSpace(space.data.value));
const base = computed(() => `/${props.org}/spaces/${props.space}`);
const tabs = computed(() =>
  spaceViews(base.value, boards.data.value ?? [], !!space.data.value?.documents_tab, route.path),
);
const newBoard = ref(false);
// The view stays mounted while switching documents.
const viewKey = computed(() => route.path.replace(/\/docs(\/.*)?$/, '/docs'));
</script>

<template>
  <div class="flex h-full flex-col">
    <header class="shrink-0 px-6 pt-5 max-sm:px-4">
      <UiPageHeader :parent="{ label: 'Spaces', to: `/${org}/spaces` }">
        <SpaceIcon v-if="space.data.value" :space="space.data.value" :size="24" />
        <h1 class="truncate text-xl font-semibold text-text">
          {{ space.data.value?.name ?? props.space }}
        </h1>
        <UiPopover align="end" :width="240">
          <template #trigger
            ><UiButton variant="subtle" icon aria-label="More actions"
              ><Ellipsis :size="18" /></UiButton
          ></template>
          <template #default="{ close }">
            <p class="px-2.5 pb-1.5 pt-1 text-xs text-subtlest">
              {{ space.data.value?.key }} · {{ space.data.value?.access }} space · lead
              {{ space.data.value?.lead?.display_name ?? 'none' }}
            </p>
            <UiMenuItem :to="`${base}/settings`" @click="close()"
              ><Settings :size="16" /> Space settings</UiMenuItem
            >
          </template>
        </UiPopover>
      </UiPageHeader>
      <UiNavTabs :tabs="tabs" label="Views" class="mt-3">
        <UiButton
          v-if="canEdit"
          variant="subtle"
          icon
          class="shrink-0"
          aria-label="Add a view"
          title="Add a view"
          @click="newBoard = true"
          ><Plus :size="16"
        /></UiButton>
      </UiNavTabs>
    </header>
    <div class="min-h-0 flex-1">
      <p v-if="space.isError.value" class="p-6 text-danger">{{ space.error.value?.message }}</p>
      <RouterView v-else v-slot="{ Component }">
        <component :is="Component" :key="viewKey" />
      </RouterView>
    </div>

    <AddViewDialog
      v-if="newBoard"
      :org="org"
      :space="props.space"
      :space-name="space.data.value?.name"
      :has-documents="!!space.data.value?.documents_tab"
      @close="newBoard = false"
    />
  </div>
</template>
