<script setup lang="ts">
import { UiField } from '@/shared/ui';
import type { useCreatePlan } from '@/application/projects/useCreatePlan';
import { initiativeStatuses, priorities, projectStatuses } from '@/domain/projects/plan';

const props = defineProps<{ model: ReturnType<typeof useCreatePlan> }>();
const { isProject, form, members, initiatives } = props.model;
</script>

<template>
  <div class="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
    <UiField label="Status">
      <select v-model="form.status" class="input">
        <option
          v-for="s in isProject ? projectStatuses : initiativeStatuses"
          :key="s.k"
          :value="s.k"
        >
          {{ s.label }}
        </option>
      </select>
    </UiField>
    <UiField :label="isProject ? 'Lead' : 'Owner'">
      <select v-model="form.person" class="input">
        <option value="">Nobody</option>
        <option v-for="m in members.data.value" :key="m.id" :value="m.id">
          {{ m.display_name }}
        </option>
      </select>
    </UiField>
    <UiField v-if="isProject" label="Priority">
      <select v-model.number="form.priority" class="input">
        <option v-for="p in priorities" :key="p.v" :value="p.v">{{ p.label }}</option>
      </select>
    </UiField>
    <UiField v-if="isProject" label="Initiative">
      <select v-model="form.initiative" class="input">
        <option value="">None</option>
        <option v-for="n in initiatives.data.value" :key="n.id" :value="n.id">{{ n.name }}</option>
      </select>
    </UiField>
    <UiField v-if="isProject" label="Start date"
      ><input v-model="form.start_date" type="date" class="input"
    /></UiField>
    <UiField label="Target date"
      ><input v-model="form.target_date" type="date" class="input"
    /></UiField>
  </div>
</template>
