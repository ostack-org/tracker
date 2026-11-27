<script setup lang="ts">
// A dropdown of checkboxes; shows how many values are picked.
import { ChevronDown } from 'lucide-vue-next';
import UiButton from '../button/UiButton.vue';
import UiPopover from '../overlay/UiPopover.vue';

defineProps<{ label: string; options: { value: string; label: string }[] }>();
const model = defineModel<string[]>({ required: true });
function toggle(v: string) {
  model.value = model.value.includes(v) ? model.value.filter((x) => x !== v) : [...model.value, v];
}
</script>

<template>
  <UiPopover :width="220">
    <template #trigger="{ open }">
      <UiButton :selected="model.length > 0 || open">
        {{ label
        }}<span
          v-if="model.length"
          class="rounded-full bg-brand px-1.5 text-[11px] font-bold leading-4 text-on-brand"
          >{{ model.length }}</span
        >
        <ChevronDown :size="16" />
      </UiButton>
    </template>
    <label v-for="o in options" :key="o.value" class="menu-item">
      <input
        type="checkbox"
        class="size-4 accent-[var(--brand)]"
        :checked="model.includes(o.value)"
        @change="toggle(o.value)"
      />
      <slot name="option" :option="o"
        ><span class="truncate">{{ o.label }}</span></slot
      >
    </label>
    <p v-if="!options.length" class="px-3 py-2 text-subtlest">Nothing to filter</p>
    <button
      v-if="model.length"
      type="button"
      class="menu-item border-t border-border text-subtle"
      @click="model = []"
    >
      Clear
    </button>
  </UiPopover>
</template>
