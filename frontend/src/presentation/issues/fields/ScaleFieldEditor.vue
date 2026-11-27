<script setup lang="ts">
// A number picked from a scale, like story points.
import { ChevronDown } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiMenuItem, UiPopover } from '@/shared/ui';
import type { FieldValue } from '@/domain/issues/types';
import { triggerClass, type FieldEditorProps } from './editorProps';

const props = defineProps<FieldEditorProps>();
const emit = defineEmits<{ save: [value: FieldValue] }>();
const step = computed(() => props.field.options.find((o) => o.value === props.value));
</script>

<template>
  <UiPopover v-if="editable" :width="180">
    <template #trigger
      ><button type="button" :class="triggerClass(variant)" :aria-label="field.name">
        <span v-if="step" class="chip">{{ step.name }}</span><span
          v-else-if="value != null"
          class="text-sm"
          >{{ value }}</span
        ><span v-else class="text-subtle">None</span>
        <ChevronDown v-if="variant === 'form'" :size="16" class="ml-auto text-subtle" /></button
    ></template>
    <template #default="{ close }">
      <UiMenuItem
        :selected="value == null"
        @click="
          close();
          emit('save', null);
        "
        >None</UiMenuItem
      >
      <UiMenuItem
        v-for="o in field.options"
        :key="o.id"
        :selected="step?.id === o.id"
        check
        @click="
          close();
          emit('save', o.value ?? null);
        "
      >
        <span class="flex-1 truncate">{{ o.name }}</span><span
          v-if="o.name !== String(o.value)"
          class="text-xs text-subtlest"
          >{{ o.value }}</span
        >
      </UiMenuItem>
    </template>
  </UiPopover>
  <div v-else class="py-1.5">
    <span v-if="step" class="chip">{{ step.name }}</span><span v-else class="text-subtle"
      >None</span
    >
  </div>
</template>
