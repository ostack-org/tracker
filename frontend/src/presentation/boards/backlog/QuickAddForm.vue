<script setup lang="ts">
import { TypeIcon } from '@/presentation/issues';
import { quickTypes } from '@/application/boards/useQuickAdd';
import { useBacklogContext } from './context';

defineProps<{ list: string }>();
const { quick } = useBacklogContext();
</script>

<template>
  <form
    class="mt-1 flex items-center gap-2 rounded-md border-2 border-focus bg-surface px-2"
    @submit.prevent="quick.submit(list)"
  >
    <select
      v-model="quick.type"
      class="h-9 bg-transparent text-sm text-text outline-none"
      aria-label="Work type"
    >
      <option v-for="t in quickTypes" :key="t">{{ t }}</option>
    </select>
    <TypeIcon :type="quick.type" />
    <input
      v-model="quick.title"
      class="h-9 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-subtlest"
      placeholder="What needs to be done?"
      maxlength="255"
      autofocus
      @keydown.esc="quick.close()"
      @blur="quick.leave()"
    />
  </form>
</template>
