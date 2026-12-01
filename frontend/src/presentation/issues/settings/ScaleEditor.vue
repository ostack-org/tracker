<script setup lang="ts">
// How a number field is filled in: any number, or a step on a scale.
import { Plus, X } from 'lucide-vue-next';
import { UiButton } from '@/shared/ui';
import { scales } from '@/domain/issues/scales';
import type { FieldOption } from '@/domain/issues/types';

defineProps<{ scale: string; options: FieldOption[]; existing: boolean; error: string }>();
const emit = defineEmits<{ pick: [scale: string] }>();
</script>

<template>
  <div>
    <span class="field-label">Values</span>
    <select
      :value="scale"
      class="input"
      aria-label="Scale"
      @change="emit('pick', ($event.target as HTMLSelectElement).value)"
    >
      <option value="free">Any number</option>
      <option v-for="sc in scales" :key="sc.key" :value="sc.key">
        {{ sc.label }} ({{ sc.steps.map((st) => st.name).join(', ') }})
      </option>
      <option value="custom">Custom scale</option>
    </select>
    <div v-if="scale === 'custom'" class="mt-2 flex flex-col gap-1">
      <div class="grid grid-cols-[1fr_6rem_1.75rem] gap-2 text-xs text-subtlest">
        <span>Label</span><span>Counts as</span>
      </div>
      <div
        v-for="(o, n) in options"
        :key="n"
        class="grid grid-cols-[1fr_6rem_1.75rem] items-center gap-2"
      >
        <input
          v-model="o.name"
          class="input input-sm"
          maxlength="60"
          :aria-label="`Step ${n + 1} label`"
        />
        <input
          v-model.number="o.value"
          type="number"
          step="any"
          class="input input-sm"
          :aria-label="`Step ${n + 1} value`"
        />
        <UiButton
          variant="subtle"
          icon
          compact
          :aria-label="`Remove ${o.name}`"
          @click="options.splice(n, 1)"
          ><X :size="14"
        /></UiButton>
      </div>
      <UiButton
        variant="subtle"
        size="sm"
        class="self-start"
        @click="options.push({ id: '', name: '', value: undefined })"
        ><Plus :size="14" /> Add step</UiButton
      >
    </div>
    <div v-else-if="scale !== 'free'" class="mt-2 flex flex-wrap gap-1">
      <span v-for="o in options" :key="o.name" class="chip"
        >{{ o.name
        }}<span v-if="o.name !== String(o.value)" class="text-subtlest"
          >&nbsp;= {{ o.value }}</span
        ></span
      >
    </div>
    <p class="mt-1 text-xs text-subtlest">
      {{
        scale === 'free'
          ? 'People type any number.'
          : 'People pick from a dropdown. Each step counts as its number in totals.'
      }}<template v-if="existing && scale !== 'free'">
        Values that aren’t on the new scale are cleared.</template
      >
    </p>
    <p v-if="error" class="mt-1 error-text" role="alert">{{ error }}</p>
  </div>
</template>
