<script setup lang="ts">
// A person's initials on a colour that stays theirs; a silhouette for nobody.
import { computed } from 'vue';
import { User } from 'lucide-vue-next';
import type { Person } from '@/shared/domain/person';
import { pickColor, tokenColors } from '@/shared/lib/colors';

const props = withDefaults(defineProps<{ person: Person | null | undefined; size?: number }>(), {
  size: 24,
});
const initials = computed(() =>
  (props.person?.display_name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase(),
);
const palette = tokenColors(
  'blue',
  'purple',
  'green',
  'orange',
  'cyan',
  'pink',
  'teal',
  'red',
  'yellow',
);
const background = computed(() => pickColor(props.person?.id ?? '', palette, 7));
</script>

<template>
  <span
    v-if="person"
    :title="person.display_name"
    class="inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-[var(--on-accent)]"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      fontSize: `${Math.max(9, Math.round(size * 0.4))}px`,
      background,
    }"
    >{{ initials }}</span
  >
  <span
    v-else
    title="Unassigned"
    class="inline-flex shrink-0 items-center justify-center rounded-full bg-chip text-subtle"
    :style="{ width: `${size}px`, height: `${size}px` }"
    ><User :size="Math.round(size * 0.62)" :stroke-width="2.2"
  /></span>
</template>
