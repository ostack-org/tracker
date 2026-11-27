<script setup lang="ts">
import { computed } from 'vue';
// Work type marks: a full-size line glyph in the type's colour, no tile.
// task = checklist, sub-task = branch, bug = beetle, epic = summit,
// story = bookmark, initiative = target.
const props = withDefaults(defineProps<{ type: string; size?: number }>(), { size: 16 });
const kinds: Record<string, string> = {
  bug: 'red',
  epic: 'purple',
  story: 'green',
  'sub-task': 'teal',
  initiative: 'orange',
  task: 'blue',
};
const kind = computed(() => {
  const t = props.type.toLowerCase().replace(/[\s_]/g, '-').replace('subtask', 'sub-task');
  return t in kinds ? t : 'task';
});
const color = computed(() => `var(--c-${kinds[kind.value]})`);
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 16 16"
    fill="none"
    class="shrink-0"
    role="img"
    :aria-label="type"
  >
    <title>{{ type }}</title>
    <g :style="{ stroke: color }" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
      <template v-if="kind === 'task'">
        <path d="M6.5 3.5h7.5M6.5 8h7.5M6.5 12.5h7.5" />
        <circle cx="2.75" cy="3.5" r="1.1" :style="{ fill: color }" />
        <circle cx="2.75" cy="8" r="1.1" :style="{ fill: color }" />
        <circle cx="2.75" cy="12.5" r="1.1" :style="{ fill: color }" />
      </template>
      <template v-else-if="kind === 'sub-task'">
        <path d="M3.5 2v6.5a3 3 0 0 0 3 3h7" />
        <path d="m10.75 8.75 2.75 2.75-2.75 2.75" />
      </template>
      <template v-else-if="kind === 'bug'">
        <ellipse cx="8" cy="9.5" rx="4" ry="4.75" />
        <path d="M8 5.75v8.5M5.75 5.4 4.25 3.5M10.25 5.4l1.5-1.9M1.75 9.5H4M12 9.5h2.25" />
      </template>
      <template v-else-if="kind === 'epic'">
        <path d="M1.5 13.5 6 4l3 5.75 2-3.25 3.5 7z" />
      </template>
      <template v-else-if="kind === 'story'">
        <path
          d="M4 1.75h8a1 1 0 0 1 1 1v11a.5.5 0 0 1-.78.42L8 11.5l-4.22 2.67A.5.5 0 0 1 3 13.75v-11a1 1 0 0 1 1-1z"
        />
      </template>
      <template v-else>
        <circle cx="8" cy="8" r="6.25" />
        <circle cx="8" cy="8" r="2.25" :style="{ fill: color }" />
      </template>
    </g>
  </svg>
</template>
