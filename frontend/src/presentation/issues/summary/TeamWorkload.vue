<script setup lang="ts">
import { computed } from 'vue';
import { UiPersonName } from '@/shared/ui';
import { shareByAssignee } from '@/domain/issues/summary';
import type { Card } from '@/domain/issues/types';
import DashboardCard from './DashboardCard.vue';
import ShareBars from './ShareBars.vue';

const props = defineProps<{ cards: Card[] }>();
const workload = computed(() => shareByAssignee(props.cards));
</script>

<template>
  <DashboardCard title="Team workload" hint="Monitor the capacity of your team.">
    <ShareBars
      :rows="workload"
      heading="Assignee"
      bar-heading="Work distribution"
      color="var(--brand-2)"
      label-width="wide"
    >
      <template #label="{ row }"
        ><span class="flex min-w-0 items-center gap-2 text-text"
          ><UiPersonName :person="row.person" empty-class="" /></span
      ></template>
    </ShareBars>
  </DashboardCard>
</template>
