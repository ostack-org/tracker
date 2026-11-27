<script setup lang="ts">
// Overlapping avatars that filter by who the work is assigned to.
import { computed } from 'vue';
import { UiAvatar } from '@/shared/ui';
import type { Person } from '@/shared/domain/person';

const props = defineProps<{ people: Person[]; unassigned: boolean; picked: string[] }>();
const emit = defineEmits<{ toggle: [id: string] }>();
const choices = computed(() => [
  ...props.people
    .slice(0, 6)
    .map((p) => ({ id: p.id, title: p.display_name, person: p as Person | null })),
  ...(props.unassigned ? [{ id: 'none', title: 'Unassigned', person: null }] : []),
]);
</script>

<template>
  <div class="flex items-center pl-1">
    <button
      v-for="c in choices"
      :key="c.id"
      type="button"
      class="-ml-1 cursor-pointer rounded-full bg-surface transition first:ml-0 hover:z-10 hover:-translate-y-0.5"
      :class="picked.includes(c.id) ? 'z-10 ring-2 ring-brand' : 'ring-2 ring-surface'"
      :title="c.title"
      :aria-pressed="picked.includes(c.id)"
      @click="emit('toggle', c.id)"
    >
      <UiAvatar :person="c.person" :size="30" />
    </button>
  </div>
</template>
