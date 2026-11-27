<script setup lang="ts">
import { UiPopover, UiProperty } from '@/shared/ui';
import AppearancePicker from '../marks/AppearancePicker.vue';
import PlanIcon from '../marks/PlanIcon.vue';

defineProps<{ icon: string; color: string; editable: boolean }>();
const emit = defineEmits<{ change: [changes: { icon?: string; color?: string }] }>();
</script>

<template>
  <UiProperty label="Icon">
    <UiPopover v-if="editable" :width="236">
      <template #trigger
        ><button type="button" class="field-button" aria-label="Icon and colour">
          <PlanIcon :icon="icon" :color="color" :size="24" /></button
      ></template>
      <AppearancePicker
        :icon="icon"
        :color="color"
        @icon="(k) => emit('change', { icon: k })"
        @color="(c) => emit('change', { color: c })"
      />
    </UiPopover>
    <div v-else class="py-1.5"><PlanIcon :icon="icon" :color="color" :size="24" /></div>
  </UiProperty>
</template>
