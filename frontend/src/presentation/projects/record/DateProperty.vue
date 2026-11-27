<script setup lang="ts">
import { UiProperty } from '@/shared/ui';

defineProps<{ label: string; value: string | null; editable: boolean }>();
const emit = defineEmits<{ change: [value: string | null] }>();
</script>

<template>
  <UiProperty :label="label"
    ><input
      type="date"
      class="field-inline"
      :value="value ?? ''"
      :readonly="!editable"
      :aria-label="label"
      @change="emit('change', ($event.target as HTMLInputElement).value || null)"
  /></UiProperty>
</template>
