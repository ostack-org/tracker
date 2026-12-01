<script setup lang="ts">
// The order, visibility and required marks of a work item's optional fields.
import { Asterisk, ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton, askToConfirm } from '@/shared/ui';
import { canRequire, fieldTypeNames, layoutKeys } from '@/domain/issues/fields';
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
// A hidden field can't be required, since nobody could fill it in.
const toggle = (i: number) =>
  settings.saveLayout(
    items.value.map((x, n) => (n === i ? { ...x, hidden: !x.hidden, required: false } : x)),
  );
const toggleRequired = (i: number) =>
  settings.saveLayout(items.value.map((x, n) => (n === i ? { ...x, required: !x.required } : x)));
async function reset() {
  if (
    await askToConfirm({
      title: 'Use the organization’s layout again?',
      message: 'This space’s order and hidden fields are dropped.',
      action: 'Reset layout',
    })
  )
    settings.resetLayout();
}
</script>

<template>
  <section class="mb-10">
    <div class="mb-1 flex items-center gap-2">
      <h2 class="section-title">Work item layout</h2>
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
      their values are kept. Required fields must be filled to create a work item, by people and
      agents alike. Title, description, status and assignee always show.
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
        <span v-if="it.required" class="lozenge bg-neutral text-subtle">Required</span>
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
            :class="it.required && 'text-text'"
            :disabled="!canRequire(it.key) || it.hidden"
            :aria-pressed="!!it.required"
            :aria-label="`${it.required ? 'Make optional' : 'Require'} ${itemName(it.key)}`"
            :title="
              canRequire(it.key) ? (it.required ? 'Make optional' : 'Require') : 'Can’t be required'
            "
            @click="toggleRequired(i)"
            ><Asterisk :size="14"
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
