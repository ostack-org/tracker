<script setup lang="ts">
import { computed } from 'vue';
import { shareByType } from '@/domain/issues/summary';
import type { Card } from '@/domain/issues/types';
import TypeIcon from '../marks/TypeIcon.vue';
import DashboardCard from './DashboardCard.vue';
import ShareBars from './ShareBars.vue';

const props = defineProps<{ cards: Card[] }>();
const types = computed(() => shareByType(props.cards));
</script>

<template>
  <DashboardCard title="Types of work" hint="Get a breakdown of work items by their types.">
    <ShareBars
      :rows="types"
      heading="Type"
      bar-heading="Distribution"
      color="var(--brand)"
      label-width="narrow"
    >
      <template #label="{ row }"
        ><span class="flex items-center gap-2 text-text"
          ><TypeIcon :type="row.key" /> {{ row.key }}</span
        ></template
      >
    </ShareBars>
  </DashboardCard>
</template>
