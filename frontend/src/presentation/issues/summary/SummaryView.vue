<script setup lang="ts">
import { computed } from 'vue';
import { useSearch } from '@/application/issues/queries';
import EpicProgress from './EpicProgress.vue';
import PriorityBreakdown from './PriorityBreakdown.vue';
import RecentStats from './RecentStats.vue';
import StatusOverview from './StatusOverview.vue';
import TeamWorkload from './TeamWorkload.vue';
import TypesOfWork from './TypesOfWork.vue';

const props = defineProps<{ org: string; space: string }>();
const issues = useSearch(
  () => props.org,
  () => ({ spaces: [props.space] }),
  2000,
);
const cards = computed(() => issues.data.value ?? []);
</script>

<template>
  <div class="page overflow-y-auto">
    <p v-if="issues.isError.value" class="error-text" role="alert">
      {{ issues.error.value?.message }}
    </p>
    <RecentStats :cards="cards" />
    <div class="grid grid-cols-2 gap-4 max-lg:grid-cols-1">
      <StatusOverview :cards="cards" />
      <PriorityBreakdown :cards="cards" />
      <TypesOfWork :cards="cards" />
      <TeamWorkload :cards="cards" />
      <EpicProgress :cards="cards" />
    </div>
  </div>
</template>
