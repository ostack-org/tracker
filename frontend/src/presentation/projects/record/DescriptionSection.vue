<script setup lang="ts">
import { RichText, UiSectionToggle } from '@/shared/ui';
import type { PlanEditor } from '@/application/projects/usePlanEditor';

const props = defineProps<{ editor: PlanEditor; canWrite: boolean; hint: string }>();
const open = defineModel<boolean>('open', { required: true });
const { description, saveDescription } = props.editor;
</script>

<template>
  <section class="mb-6">
    <UiSectionToggle :open="open" class="mb-1" @click="open = !open">Description</UiSectionToggle>
    <RichText
      v-if="open"
      v-model="description"
      :editable="canWrite"
      :placeholder="canWrite ? hint : 'No description'"
      @blur="saveDescription"
    />
  </section>
</template>
