<script setup lang="ts">
import { computed } from 'vue';
import type { Card } from '@/domain/issues';
import { UiButton, UiField, UiModal } from '@/shared/ui';
import type { useSprintCompletion } from '@/application/boards/useSprintCompletion';
import type { Sprint } from '@/domain/boards/types';

const props = defineProps<{
  sprint: Sprint;
  cards: Card[];
  completion: ReturnType<typeof useSprintCompletion>;
}>();
const c = props.completion;
const unfinished = computed(() => props.cards.filter((x) => x.status.category !== 'done').length);
const finished = computed(() => props.cards.length - unfinished.value);
</script>

<template>
  <UiModal :title="`Complete ${sprint.name}`" size="sm" @close="c.completing = false">
    <p class="mb-4 text-text">
      This sprint contains <b>{{ finished }}</b> completed work item{{
        finished === 1 ? '' : 's'
      }}
      and <b>{{ unfinished }}</b> open work item{{ unfinished === 1 ? '' : 's' }}.
    </p>
    <UiField v-if="unfinished" label="Move open work items to">
      <select v-model="c.moveTo" class="input">
        <option value="backlog">Backlog</option>
        <option v-for="s in c.future.data" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
    </UiField>
    <p v-if="c.complete.error" class="mt-3 error-text" role="alert">
      {{ c.complete.error.message }}
    </p>
    <template #footer="{ close }">
      <UiButton variant="subtle" @click="close">Cancel</UiButton>
      <UiButton variant="primary" :disabled="c.complete.isPending" @click="c.complete.mutate()"
        >Complete sprint</UiButton
      >
    </template>
  </UiModal>
</template>
