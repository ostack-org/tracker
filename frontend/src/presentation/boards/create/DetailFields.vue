<script setup lang="ts">
// The optional fields the space's layout offers.
import { FieldEditor, PriorityIcon } from '@/presentation/issues';
import { UiField, UiIconSelect } from '@/shared/ui';
import type { CreateWorkItem } from '@/application/boards/useCreateWorkItem';
import AssigneeField from './AssigneeField.vue';

const props = defineProps<{ org: string; model: CreateWorkItem }>();
const { form, config, shown, required, customFields, level, parentOptions } = props.model;
const label = (name: string, key: string) => (required(key) ? `${name} *` : name);
</script>

<template>
  <div class="grid max-w-sm gap-5">
    <AssigneeField :org="org" :model="model" />
    <UiField
      v-if="level < 0 || (shown('parent') && (level === 0 || parentOptions.length))"
      :label="`Parent${level < 0 ? ' *' : ''}`"
    >
      <select v-model="form.parent" class="input" :required="level < 0">
        <option value="">None</option>
        <option v-for="p in parentOptions" :key="p.key" :value="p.key">
          {{ p.key }} {{ p.title }}
        </option>
      </select>
    </UiField>
    <UiField v-if="shown('priority')" label="Priority">
      <UiIconSelect v-model="form.priority">
        <template #icon="slot"
          ><PriorityIcon :priority="form.priority" :class="slot.class"
        /></template>
        <option v-for="p in config.data.value?.priorities" :key="p.id" :value="p.name">
          {{ p.name }}
        </option>
      </UiIconSelect>
    </UiField>
    <UiField v-if="shown('labels')" :label="label('Labels', 'labels')"
      ><input
        v-model="form.labels"
        class="input"
        placeholder="Separate with spaces or commas"
        :required="required('labels')"
    /></UiField>
    <UiField
      v-for="cf in customFields"
      :key="cf.id"
      :label="label(cf.name, cf.id)"
      :help="cf.description ?? undefined"
      as="div"
    >
      <FieldEditor
        :field="cf"
        :value="form.fields[cf.id]"
        :org="org"
        variant="form"
        @save="(v) => (form.fields = { ...form.fields, [cf.id]: v })"
      />
    </UiField>
  </div>
</template>
