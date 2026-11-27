<script setup lang="ts">
import { computed } from 'vue';
import { PriorityIcon } from '@/presentation/issues';
import { UiMenuItem, UiPopover, UiProperty } from '@/shared/ui';
import { priorities, priorityName } from '@/domain/projects/plan';

const props = defineProps<{ value: number; editable: boolean }>();
const emit = defineEmits<{ change: [value: number] }>();
const label = computed(() =>
  props.value ? priorities.find((x) => x.v === props.value)?.label : 'None',
);
</script>

<template>
  <UiProperty label="Priority">
    <UiPopover v-if="editable" :width="180">
      <template #trigger
        ><button type="button" class="field-button">
          <PriorityIcon :priority="priorityName(value)" /><span :class="!value && 'text-subtle'">{{
            label
          }}</span>
        </button></template
      >
      <template #default="{ close }">
        <UiMenuItem
          v-for="x in priorities"
          :key="x.v"
          :selected="value === x.v"
          @click="
            close();
            emit('change', x.v);
          "
          ><PriorityIcon :priority="priorityName(x.v)" /><span :class="!x.v && 'pl-5'">{{
            x.v ? x.label : 'None'
          }}</span></UiMenuItem
        >
      </template>
    </UiPopover>
    <div v-else class="flex items-center gap-2 py-1.5">
      <PriorityIcon :priority="priorityName(value)" />{{ label }}
    </div>
  </UiProperty>
</template>
