<script setup lang="ts">
// The selected transition: its name, where it goes from and to, and its rules.
import { computed } from 'vue';
import { UiButton, UiCheckboxMenu, UiField } from '@/shared/ui';
import type { WorkflowEditor } from '@/application/issues/useWorkflowEditor';
import TransitionRules from '../TransitionRules.vue';

const props = defineProps<{
  editor: WorkflowEditor;
  index: number;
  statuses: { id: string; name: string }[];
  readonly: boolean;
}>();
const t = computed(() => props.editor.draft.transitions[props.index]!);
const nameOf = (id: string) => props.statuses.find((s) => s.id === id)?.name ?? 'Unknown status';
const fromOptions = computed(() =>
  props.statuses.filter((s) => s.id !== t.value.to).map((s) => ({ value: s.id, label: s.name })),
);
const from = computed({
  get: () => t.value.from,
  set: (v: string[]) => (t.value.from = v),
});
/** A transition's only source can't be its target. */
const targets = computed(() =>
  props.statuses.filter((s) => !(t.value.from.length === 1 && t.value.from[0] === s.id)),
);
const summary = computed(() =>
  t.value.from.length
    ? `${t.value.from.map(nameOf).join(', ')} → ${nameOf(t.value.to)}`
    : `Any status → ${nameOf(t.value.to)}`,
);
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
      <div>
        <h2 class="text-lg font-semibold text-text">Transition</h2>
        <p class="text-sm text-subtle">{{ summary }}</p>
      </div>
      <UiField label="Name">
        <input
          v-model="t.name"
          class="input"
          maxlength="60"
          placeholder="e.g. Start work"
          :disabled="readonly"
        />
      </UiField>
      <UiField label="From" as="div">
        <UiCheckboxMenu
          v-if="!readonly"
          v-model="from"
          :label="t.from.length ? t.from.map(nameOf).join(', ') : 'Any status'"
          :options="fromOptions"
        />
        <p v-else class="text-sm text-text">
          {{ t.from.length ? t.from.map(nameOf).join(', ') : 'Any status' }}
        </p>
        <p class="mt-1 text-xs text-subtlest">With none picked it is open from every status.</p>
      </UiField>
      <UiField label="To">
        <select
          :value="t.to"
          class="input"
          :disabled="readonly"
          @change="editor.retarget(index, ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="s in targets" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </UiField>
      <div class="border-t border-border pt-5">
        <h3 class="mb-3 text-xs font-semibold uppercase tracking-wide text-subtle">Rules</h3>
        <TransitionRules :transition="t" :disabled="readonly" />
      </div>
    </div>
    <div v-if="!readonly" class="border-t border-border p-4">
      <UiButton variant="danger" size="sm" @click="editor.removeTransition(index)"
        >Delete transition</UiButton
      >
    </div>
  </div>
</template>
