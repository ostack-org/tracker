<script setup lang="ts">
// Adds a view to a space: a board of some type, or the Documents tab.
import { Columns3, FileText, List, SquareKanban } from 'lucide-vue-next';
import { computed, type Component } from 'vue';
import { UiButton, UiField, UiModal } from '@/shared/ui';
import { useAddView, type ViewType } from './useAddView';

const props = defineProps<{
  org: string;
  space: string;
  spaceName: string | undefined;
  hasDocuments: boolean;
}>();
const emit = defineEmits<{ close: [] }>();
const { form, create } = useAddView(
  () => props,
  () => emit('close'),
);
const types: { value: ViewType; label: string; hint: string; icon: Component }[] = [
  {
    value: 'kanban',
    label: 'Kanban',
    hint: 'Visualize a continuous flow of work across status columns.',
    icon: SquareKanban,
  },
  {
    value: 'scrum',
    label: 'Scrum',
    hint: 'Plan work in time-boxed sprints from a backlog.',
    icon: Columns3,
  },
  { value: 'list', label: 'List', hint: 'A ranked list of every matching work item.', icon: List },
  {
    value: 'docs',
    label: 'Documents',
    hint: 'Specs, plans and notes in markdown, grouped however you like.',
    icon: FileText,
  },
];
const options = computed(() => types.filter((t) => t.value !== 'docs' || !props.hasDocuments));
const pending = create.isPending,
  error = create.error;
</script>

<template>
  <UiModal title="Add a view" @close="emit('close')">
    <form id="new-board" class="space-y-4" @submit.prevent="create.mutate()">
      <div class="grid gap-2">
        <label
          v-for="t in options"
          :key="t.value"
          class="flex cursor-pointer items-start gap-3 rounded-md border p-3"
          :class="
            form.type === t.value ? 'border-brand bg-selected' : 'border-border hover:bg-hover'
          "
        >
          <input v-model="form.type" type="radio" :value="t.value" class="sr-only" />
          <component :is="t.icon" :size="20" class="mt-0.5 text-subtle" />
          <span
            ><span class="block font-semibold text-text">{{ t.label }}</span
            ><span class="text-sm text-subtle">{{ t.hint }}</span></span
          >
        </label>
      </div>
      <template v-if="form.type !== 'docs'">
        <UiField label="Name"
          ><input
            v-model="form.name"
            class="input"
            :placeholder="`${spaceName ?? ''} ${form.type === 'scrum' ? 'sprints' : 'board'}`"
        /></UiField>
        <UiField label="What should it show?">
          <input v-model="form.request" class="input" placeholder="Everything in this space" />
          <span class="mt-1 block text-xs text-subtlest"
            >Describe it in your own words; it's kept with the board.</span
          >
        </UiField>
      </template>
      <p v-if="error" class="error-text" role="alert">{{ error.message }}</p>
    </form>
    <template #footer="{ close }">
      <UiButton variant="subtle" @click="close">Cancel</UiButton>
      <UiButton type="submit" variant="primary" form="new-board" :disabled="pending"
        >Create</UiButton
      >
    </template>
  </UiModal>
</template>
