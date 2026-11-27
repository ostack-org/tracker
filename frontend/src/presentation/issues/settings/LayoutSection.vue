<script setup lang="ts">
// The order and visibility of a work item's optional fields.
import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton } from '@/shared/ui';
import { fieldTypeNames, layoutKeys } from '@/domain/issues/fields';
import { useSettings } from './context';

const settings = useSettings();
const { layout, canWrite, space } = settings;
const items = computed(() => layout.data.value?.items ?? []);
const fieldById = (id: string) => layout.data.value?.fields.find((f) => f.id === id);
const itemName = (k: string) =>
  (layoutKeys as Record<string, string>)[k] ?? fieldById(k)?.name ?? k;
const typeName = (k: string) => {
  const f = fieldById(k);
  return f ? fieldTypeNames[f.type] : 'Built-in';
};
function move(i: number, by: number) {
  const next = items.value.map((x) => ({ ...x }));
  const t = next[i]!;
  next[i] = next[i + by]!;
  next[i + by] = t;
  settings.saveLayout(next);
}
const toggle = (i: number) =>
  settings.saveLayout(items.value.map((x, n) => (n === i ? { ...x, hidden: !x.hidden } : x)));
function reset() {
  if (
    confirm(
      'Use the organization’s layout again? This space’s order and hidden fields are dropped.',
    )
  )
    settings.resetLayout();
}
</script>

<template>
  <section class="mb-10">
    <div class="mb-1 flex items-center gap-2">
      <h2 class="text-base font-semibold text-text">Work item layout</h2>
      <span
        v-if="space() && layout.data.value"
        class="lozenge"
        :class="layout.data.value.custom ? 'bg-selected text-text' : 'bg-neutral text-subtle'"
        >{{ layout.data.value.custom ? 'Customized' : 'From template' }}</span
      >
      <UiButton
        v-if="space() && canWrite && layout.data.value?.custom"
        variant="subtle"
        size="sm"
        class="ml-auto"
        @click="reset"
        ><RotateCcw :size="14" /> Reset to template</UiButton
      >
    </div>
    <p class="mb-3 text-sm text-subtle">
      The order of a work item’s details. Hidden fields stay out of the details and the create form;
      their values are kept. Title, description, status and assignee always show.
    </p>
    <ol class="overflow-hidden rounded-lg border border-border">
      <li
        v-for="(it, i) in items"
        :key="it.key"
        class="flex h-11 items-center gap-2 border-b border-border px-3 last:border-0"
        :class="it.hidden && 'bg-sunken'"
      >
        <span class="w-5 text-xs text-subtlest">{{ i + 1 }}</span>
        <span
          class="flex-1 truncate text-sm"
          :class="it.hidden ? 'text-subtlest line-through' : 'text-text'"
          >{{ itemName(it.key) }}</span
        >
        <span class="text-xs text-subtlest">{{ typeName(it.key) }}</span>
        <template v-if="canWrite">
          <UiButton
            variant="subtle"
            icon
            compact
            :disabled="i === 0"
            :aria-label="`Move ${itemName(it.key)} up`"
            @click="move(i, -1)"
            ><ArrowUp :size="14"
          /></UiButton>
          <UiButton
            variant="subtle"
            icon
            compact
            :disabled="i === items.length - 1"
            :aria-label="`Move ${itemName(it.key)} down`"
            @click="move(i, 1)"
            ><ArrowDown :size="14"
          /></UiButton>
          <UiButton
            variant="subtle"
            icon
            compact
            :aria-label="`${it.hidden ? 'Show' : 'Hide'} ${itemName(it.key)}`"
            :title="it.hidden ? 'Show' : 'Hide'"
            @click="toggle(i)"
            ><component :is="it.hidden ? EyeOff : Eye" :size="14"
          /></UiButton>
        </template>
      </li>
    </ol>
  </section>
</template>
