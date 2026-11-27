<script setup lang="ts">
// An avatar beside the person's name, or a placeholder for nobody.
import type { Person } from '@/shared/domain/person';
import UiAvatar from './UiAvatar.vue';

withDefaults(
  defineProps<{
    person: Person | null | undefined;
    size?: number;
    empty?: string;
    emptyClass?: string;
  }>(),
  { size: 24, empty: 'Unassigned', emptyClass: 'text-subtlest' },
);
</script>

<template>
  <UiAvatar :person="person" :size="size" /><span class="truncate" :class="!person && emptyClass">{{
    person?.display_name ?? empty
  }}</span>
</template>
