<script setup lang="ts">
import { EyeOff, FilePlus, FolderPlus, MoreHorizontal } from 'lucide-vue-next';
import { UiButton, UiMenuItem, UiPopover, UiSearchInput } from '@/shared/ui';
import { useDocs } from './context';

const emit = defineEmits<{ hide: [] }>();
const { model, newDoc } = useDocs();
const { query, canEdit } = model;
</script>

<template>
  <div class="flex items-center gap-1 px-3 pt-3 pb-2">
    <UiSearchInput v-model="query" label="Filter documents" size="sm" class="min-w-0 flex-1" />
    <template v-if="canEdit">
      <UiButton
        variant="subtle"
        icon
        compact
        title="New document"
        aria-label="New document"
        @click="newDoc()"
        ><FilePlus :size="16"
      /></UiButton>
      <UiButton
        variant="subtle"
        icon
        compact
        title="New group"
        aria-label="New group"
        @click="model.createGroup()"
        ><FolderPlus :size="16"
      /></UiButton>
      <UiPopover align="end" :width="200">
        <template #trigger
          ><UiButton variant="subtle" icon compact aria-label="More"
            ><MoreHorizontal :size="16" /></UiButton
        ></template>
        <template #default="{ close }">
          <UiMenuItem
            @click="
              close();
              emit('hide');
            "
            ><EyeOff :size="16" /> Hide Documents tab</UiMenuItem
          >
        </template>
      </UiPopover>
    </template>
  </div>
</template>
