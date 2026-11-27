<script setup lang="ts">
import { reactive } from 'vue';
import { UiButton, UiField, UiSwatchPicker } from '@/shared/ui';
import { optionColors } from '@/domain/issues/fieldDraft';
import { levelNames } from '@/domain/issues/hierarchy';
import { categoryLabels } from '@/domain/issues/status';
import type { Category, ConfigKind } from '@/domain/issues/types';
import { useSettings } from './context';

const props = defineProps<{ kind: ConfigKind }>();
const emit = defineEmits<{ close: [] }>();
const { config, createRow } = useSettings();
const form = reactive({
  name: '',
  level: 0,
  category: 'in_progress' as Category,
  color: optionColors[0]!,
});
const extras = () =>
  props.kind === 'types'
    ? { hierarchy_level: form.level }
    : props.kind === 'statuses'
      ? { category: form.category }
      : { color: form.color, sort_order: (config.data.value?.priorities.length ?? 0) + 1 };
async function add() {
  if (!form.name.trim()) return;
  if (await createRow(props.kind, { name: form.name.trim(), ...extras() })) emit('close');
}
</script>

<template>
  <form
    class="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-border p-3"
    @submit.prevent="add"
  >
    <UiField label="Name" class="min-w-48 flex-1"
      ><input v-model="form.name" class="input" maxlength="60" autofocus
    /></UiField>
    <UiField v-if="kind === 'types'" label="Level">
      <select v-model.number="form.level" class="input w-56">
        <option v-for="(l, v) in levelNames" :key="v" :value="Number(v)">{{ l }}</option>
      </select>
    </UiField>
    <UiField v-if="kind === 'statuses'" label="Category">
      <select v-model="form.category" class="input w-40">
        <option v-for="(l, v) in categoryLabels" :key="v" :value="v">{{ l }}</option>
      </select>
    </UiField>
    <UiField v-if="kind === 'priorities'" label="Color" as="div">
      <UiSwatchPicker
        v-model="form.color"
        :colors="optionColors"
        class="flex h-8 items-center gap-1"
      />
    </UiField>
    <UiButton type="submit" variant="primary" :disabled="!form.name.trim()">Add</UiButton>
    <UiButton variant="subtle" @click="emit('close')">Cancel</UiButton>
  </form>
</template>
