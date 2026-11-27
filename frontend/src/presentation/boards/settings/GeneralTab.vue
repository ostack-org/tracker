<script setup lang="ts">
import { Trash2 } from 'lucide-vue-next';
import { UiButton, UiField } from '@/shared/ui';

const name = defineModel<string>({ required: true });
const emit = defineEmits<{ remove: [] }>();
</script>

<template>
  <div class="space-y-6">
    <UiField label="Name"><input v-model="name" class="input" maxlength="80" /></UiField>
    <div class="rounded-lg border border-danger/40 p-4">
      <h3 class="font-medium text-text">Delete this board</h3>
      <p class="mt-1 text-sm text-subtle">
        The board and its columns go away. Its work items and sprints stay in the space.
      </p>
      <UiButton variant="danger" class="mt-3" @click="emit('remove')"
        ><Trash2 :size="16" /> Delete board</UiButton
      >
    </div>
  </div>
</template>
