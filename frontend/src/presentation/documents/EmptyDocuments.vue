<script setup lang="ts">
import { FileText, FolderPlus, Plus } from 'lucide-vue-next';
import { UiButton } from '@/shared/ui';

defineProps<{ canEdit: boolean }>();
const emit = defineEmits<{ newDoc: []; newGroup: [] }>();
</script>

<template>
  <div class="grid h-full place-items-center p-6">
    <div class="max-w-sm text-center">
      <FileText :size="32" class="mx-auto mb-3 text-subtlest" :stroke-width="1.5" />
      <h2 class="mb-1 text-base font-semibold text-text">Write it down</h2>
      <p class="mb-4 text-sm text-subtle">
        Specs, plans and notes for this space, in markdown. Group them however you like.
      </p>
      <div v-if="canEdit" class="flex justify-center gap-2">
        <UiButton variant="primary" @click="emit('newDoc')"
          ><Plus :size="16" :stroke-width="2.5" /> New document</UiButton
        >
        <UiButton @click="emit('newGroup')"><FolderPlus :size="16" /> New group</UiButton>
      </div>
    </div>
  </div>
</template>
