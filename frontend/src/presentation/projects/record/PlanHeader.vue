<script setup lang="ts">
// Breadcrumb, mark and the name edited in place.
import { UiEditableTitle, UiPageHeader } from '@/shared/ui';
import type { PlanEditor } from '@/application/projects/usePlanEditor';
import PlanIcon from '../marks/PlanIcon.vue';

const props = defineProps<{
  parent: { label: string; to: string };
  record: { name: string; icon: string; color: string };
  label: string;
  editor: PlanEditor;
  canWrite: boolean;
}>();
const { name, saveName } = props.editor;
</script>

<template>
  <UiPageHeader :parent="parent">
    <PlanIcon :icon="record.icon" :color="record.color" :size="24" />
    <UiEditableTitle
      v-model="name"
      :original="record.name"
      :label="label"
      :readonly="!canWrite"
      :maxlength="100"
      @commit="saveName"
    />
  </UiPageHeader>
</template>
