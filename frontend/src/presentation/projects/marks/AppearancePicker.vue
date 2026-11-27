<script setup lang="ts">
// Pick an icon and a colour.
import { UiSwatchPicker } from '@/shared/ui';
import { swatches } from '@/shared/lib/colors';
import { iconNames } from '@/domain/projects/plan';
import PlanIcon from './PlanIcon.vue';

defineProps<{ icon: string; color: string }>();
const emit = defineEmits<{ icon: [name: string]; color: [color: string] }>();
</script>

<template>
  <div class="p-2">
    <div class="mb-2 grid grid-cols-6 gap-1">
      <button
        v-for="k in iconNames"
        :key="k"
        type="button"
        class="flex size-8 items-center justify-center rounded-md hover:bg-hover"
        :class="icon === k && 'bg-selected'"
        :aria-label="k"
        @click="emit('icon', k)"
      >
        <PlanIcon :icon="k" :color="color" :size="24" />
      </button>
    </div>
    <UiSwatchPicker
      :model-value="color"
      :colors="swatches"
      class="grid grid-cols-10 gap-1"
      @update:model-value="(c) => emit('color', c)"
    />
  </div>
</template>
