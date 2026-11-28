<script setup lang="ts">
// A status pill that opens a palette to recolour the status. The first swatch
// goes back to the category's colour.
import { Check } from 'lucide-vue-next';
import { boldTone, UiPopover } from '@/shared/ui';
import { paletteColors, type PaletteColor } from '@/shared/domain/palette';
import { categoryLabels, categoryTone } from '@/domain/issues/status';
import type { Category } from '@/domain/issues/types';
import StatusPill from './StatusPill.vue';

const props = defineProps<{
  name: string;
  category: Category;
  color?: PaletteColor | null;
  disabled?: boolean;
}>();
const emit = defineEmits<{ pick: [color: PaletteColor | null] }>();
const pick = (c: PaletteColor | null, close: () => void) => {
  close();
  if (c !== (props.color ?? null)) emit('pick', c);
};
const label = (c: string) => c.charAt(0).toUpperCase() + c.slice(1);
</script>

<template>
  <StatusPill v-if="disabled" :name="name" :category="category" :color="color" />
  <UiPopover v-else :width="196">
    <template #trigger="{ open }"
      ><button
        type="button"
        class="cursor-pointer rounded-md hover:brightness-110"
        :aria-expanded="open"
        :aria-label="`${name} colour`"
        :title="`Change the colour of ${name}`"
      >
        <StatusPill :name="name" :category="category" :color="color" /></button
    ></template>
    <template #default="{ close }">
      <p class="px-3 pt-1.5 pb-1 text-xs font-medium text-subtlest">Colour</p>
      <div class="grid grid-cols-6 gap-1.5 px-3 pb-2" role="listbox" :aria-label="`${name} colour`">
        <button
          v-for="c in [null, ...paletteColors]"
          :key="c ?? 'default'"
          type="button"
          role="option"
          :aria-selected="(color ?? null) === c"
          :title="c ? label(c) : `${categoryLabels[category]} (default)`"
          class="grid size-6 cursor-pointer place-items-center rounded-full ring-offset-2 ring-offset-overlay transition hover:scale-110 focus-visible:ring-2 focus-visible:ring-focus"
          :style="boldTone(c ?? categoryTone(category))"
          @click="pick(c, close)"
        >
          <Check v-if="(color ?? null) === c" :size="13" :stroke-width="3" />
        </button>
      </div>
      <p class="border-t border-border px-3 pt-1.5 pb-1 text-xs text-subtlest">
        Shows wherever this status does.
      </p>
    </template>
  </UiPopover>
</template>
