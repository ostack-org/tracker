<script setup lang="ts">
import { computed } from 'vue';
// Work type marks: a full-size line glyph in the type's colour, no tile.
// task = checklist, sub-task = parent box with its filled child, bug = beetle, epic = summit,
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
        <rect x="1.75" y="1.75" width="6" height="4.5" rx="1.25" />
        <path d="M4.75 6.25v4a1.75 1.75 0 0 0 1.75 1.75h2" />
        <rect x="8.5" y="9.75" width="5.75" height="4.5" rx="1.25" :style="{ fill: color }" />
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
