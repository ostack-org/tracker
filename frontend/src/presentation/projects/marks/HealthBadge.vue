<script setup lang="ts">
// Health as a lozenge: on track, at risk, off track.
import { computed } from 'vue';
import { UiLozenge } from '@/shared/ui';
import { healthOf } from '@/domain/projects/plan';
import type { Health } from '@/domain/projects/types';

const props = defineProps<{ health: Health | null | undefined; empty?: string }>();
const h = computed(() => healthOf(props.health));
</script>

<template>
  <UiLozenge v-if="h" :tone="h.tone" dot>{{ h.label }}</UiLozenge>
  <span v-else-if="empty" class="text-sm text-subtlest">{{ empty }}</span>
</template>
