<script setup lang="ts">
// The item's properties: the fixed ones, those another context adds, then the
// ones the space's layout orders.
import { computed, type Component } from 'vue';
import { UiPropertyList, UiProperty } from '@/shared/ui';
import { useLayout } from '@/application/issues/queries';
import { visibleDetails } from '@/domain/issues/fields';
import FieldEditor from '../fields/FieldEditor.vue';
import { useDialog, type PlanningSlotProps } from './context';
import AssigneeProperty from './details/AssigneeProperty.vue';
import DueDateProperty from './details/DueDateProperty.vue';
import LabelsProperty from './details/LabelsProperty.vue';
import ParentProperty from './details/ParentProperty.vue';
import PriorityProperty from './details/PriorityProperty.vue';
import ReporterProperty from './details/ReporterProperty.vue';
import StartDateProperty from './details/StartDateProperty.vue';
import TypeProperty from './details/TypeProperty.vue';

defineSlots<{ planning(props: PlanningSlotProps): unknown }>();
const { work } = useDialog();
const i = computed(() => work.item.value!);
const canEdit = work.canEdit;
const layout = useLayout(work.org, () => work.item.value?.space ?? '');
const details = computed(() => visibleDetails(layout.data.value));
const builtIn: Record<string, Component> = {
  parent: ParentProperty,
  labels: LabelsProperty,
  priority: PriorityProperty,
  start_date: StartDateProperty,
  due_date: DueDateProperty,
  reporter: ReporterProperty,
};
const update = (changes: Record<string, unknown>) => work.update.mutate(changes);
</script>

<template>
  <UiPropertyList layout="stacked">
    <AssigneeProperty />
    <TypeProperty />
    <slot name="planning" :issue="i" :can-edit="canEdit" :update="update" />
    <template v-for="d in details" :key="d.key">
      <component :is="builtIn[d.key]" v-if="builtIn[d.key]" />
      <UiProperty
        v-else-if="d.field"
        :label="d.field.name"
        :help="d.field.description ?? undefined"
      >
        <FieldEditor
          :field="d.field"
          :value="i.fields[d.field.id]"
          :org="work.org()"
          :editable="canEdit"
          @save="(v) => update({ fields: { [d.field!.id]: v } })"
        />
      </UiProperty>
    </template>
  </UiPropertyList>
</template>
