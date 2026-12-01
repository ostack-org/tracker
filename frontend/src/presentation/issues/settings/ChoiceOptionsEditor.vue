<script setup lang="ts">
// The choices of a select field. Edits the list it is given.
import { X } from 'lucide-vue-next';
import { UiButton } from '@/shared/ui';
import { optionColors } from '@/domain/issues/fieldDraft';
import type { FieldOption } from '@/domain/issues/types';

defineProps<{ options: FieldOption[]; existing: boolean }>();
const pending = defineModel<string>({ required: true });
const emit = defineEmits<{ add: [] }>();
</script>

<template>
  <div>
    <span class="field-label">Options</span>
    <div class="flex flex-col gap-1">
      <div v-for="(o, n) in options" :key="n" class="flex items-center gap-2">
        <input
          type="color"
          class="size-7 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
          :value="o.color ?? optionColors[0]"
          :aria-label="`${o.name} color`"
          @input="o.color = ($event.target as HTMLInputElement).value"
        />
        <input v-model="o.name" class="input input-sm" :aria-label="`Option ${n + 1}`" />
        <UiButton
          variant="subtle"
          icon
          compact
          :aria-label="`Remove ${o.name}`"
          @click="options.splice(n, 1)"
          ><X :size="14"
        /></UiButton>
      </div>
      <input
        v-model="pending"
        class="input input-sm"
        placeholder="Add an option and press Enter"
        @keydown.enter.prevent="emit('add')"
      />
    </div>
    <p v-if="existing" class="mt-1 text-xs text-subtlest">
      Removing an option clears it from the work items that use it.
    </p>
  </div>
</template>
