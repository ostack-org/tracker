<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiMenuItem, UiPopover } from '@/shared/ui';
import type { FieldValue } from '@/domain/issues/types';
import { tint, triggerClass, type FieldEditorProps } from './editorProps';
import OptionDot from './OptionDot.vue';

const props = defineProps<FieldEditorProps>();
const emit = defineEmits<{ save: [value: FieldValue] }>();
const picked = computed(() => props.field.options.find((o) => o.id === props.value));
</script>

<template>
  <UiPopover v-if="editable" :width="220">
    <template #trigger
      ><button type="button" :class="triggerClass(variant)">
        <span v-if="picked" class="chip" :style="tint(picked.color)">{{ picked.name }}</span><span
          v-else
          class="text-subtle"
          >None</span
        >
        <ChevronDown v-if="variant === 'form'" :size="16" class="ml-auto text-subtle" /></button
    ></template>
    <template #default="{ close }">
      <UiMenuItem
        :selected="!value"
        @click="
          close();
          emit('save', null);
        "
        >None</UiMenuItem
      >
      <UiMenuItem
        v-for="o in field.options"
        :key="o.id"
        :selected="value === o.id"
        check
        @click="
          close();
          emit('save', o.id);
        "
      >
        <OptionDot :color="o.color" /> <span class="flex-1 truncate">{{ o.name }}</span>
      </UiMenuItem>
      <p v-if="!field.options.length" class="px-3 py-1.5 text-sm text-subtlest">No options yet</p>
    </template>
  </UiPopover>
  <div v-else class="py-1.5">
    <span v-if="picked" class="chip" :style="tint(picked.color)">{{ picked.name }}</span><span
      v-else
      class="text-subtle"
      >None</span
    >
  </div>
</template>
