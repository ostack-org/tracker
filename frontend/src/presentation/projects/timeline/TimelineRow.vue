<script setup lang="ts">
import type { Row } from '@/domain/projects/timelineRows';
import TimelineLane from './TimelineLane.vue';
import TimelineRowLabel from './TimelineRowLabel.vue';

defineProps<{ row: Row }>();
</script>

<template>
  <div
    class="group relative flex h-10 border-b border-border"
    :class="row.kind === 'project' && 'bg-sunken/40'"
  >
    <TimelineRowLabel :row="row" />
    <TimelineLane :row="row" />
  </div>
</template>
