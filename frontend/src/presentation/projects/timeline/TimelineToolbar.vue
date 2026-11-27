<script setup lang="ts">
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-vue-next';
import { UiButton, UiSegmented } from '@/shared/ui';
import { zooms } from '@/domain/projects/timelineScale';
import { useTimelineContext } from './context';

const emit = defineEmits<{ today: [] }>();
const { zoom, allOpen, toggleAll } = useTimelineContext().model;
const options = zooms.map((z) => ({ key: z, label: z[0]!.toUpperCase() + z.slice(1) }));
</script>

<template>
  <div class="mb-3 flex flex-wrap items-center gap-2">
    <UiButton size="sm" @click="toggleAll">
      <component :is="allOpen ? ChevronsDownUp : ChevronsUpDown" :size="14" />
      {{ allOpen ? 'Collapse all' : 'Expand all' }}
    </UiButton>
    <UiButton size="sm" @click="emit('today')">Today</UiButton>
    <UiSegmented v-model="zoom" :options="options" label="Zoom" size="sm" class="ml-auto" />
  </div>
</template>
