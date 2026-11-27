<script setup lang="ts">
import { UiProperty } from '@/shared/ui';
import type { PlanEditor } from '@/application/projects/usePlanEditor';

const props = defineProps<{ editor: PlanEditor; editable: boolean }>();
const { summary, saveSummary } = props.editor;
const blur = (e: Event) => (e.target as HTMLInputElement).blur();
</script>

<template>
  <UiProperty label="Summary"
    ><input
      v-model="summary"
      class="field-inline"
      :readonly="!editable"
      placeholder="None"
      aria-label="Summary"
      maxlength="255"
      @blur="saveSummary"
      @keydown.enter="blur"
  /></UiProperty>
</template>
