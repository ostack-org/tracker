<script setup lang="ts">
import { ChevronDown, X } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiMenuItem, UiPopover } from '@/shared/ui';
import type { FieldValue } from '@/domain/issues/types';
import { tint, triggerClass, type FieldEditorProps } from './editorProps';
import OptionDot from './OptionDot.vue';

const props = defineProps<FieldEditorProps>();
const emit = defineEmits<{ save: [value: FieldValue] }>();
const picked = computed(() => (Array.isArray(props.value) ? props.value : []));
const option = (id: string) => props.field.options.find((o) => o.id === id);
function toggle(id: string) {
  const next = picked.value.includes(id)
    ? picked.value.filter((x) => x !== id)
    : [...picked.value, id];
  emit('save', next.length ? next : null);
}
</script>

<template>
  <UiPopover v-if="editable" :width="220">
    <template #trigger
      ><button type="button" :class="triggerClass(variant)" class="flex-wrap">
        <span v-for="id in picked" :key="id" class="chip" :style="tint(option(id)?.color)">{{
          option(id)?.name ?? '?'
        }}</span>
        <span v-if="!picked.length" class="text-subtle">None</span>
        <ChevronDown v-if="variant === 'form'" :size="16" class="ml-auto text-subtle" /></button
    ></template>
    <template #default>
      <UiMenuItem
        v-for="o in field.options"
        :key="o.id"
        :selected="picked.includes(o.id)"
        check
        @click="toggle(o.id)"
      >
        <OptionDot :color="o.color" /> <span class="flex-1 truncate">{{ o.name }}</span>
      </UiMenuItem>
      <UiMenuItem v-if="picked.length" class="text-subtle" @click="emit('save', null)"
        ><X :size="16" /> Clear</UiMenuItem
      >
      <p v-if="!field.options.length" class="px-3 py-1.5 text-sm text-subtlest">No options yet</p>
    </template>
  </UiPopover>
  <div v-else class="flex flex-wrap gap-1 py-1.5">
    <span v-for="id in picked" :key="id" class="chip" :style="tint(option(id)?.color)">{{
      option(id)?.name ?? '?'
    }}</span>
    <span v-if="!picked.length" class="text-subtle">None</span>
  </div>
</template>
