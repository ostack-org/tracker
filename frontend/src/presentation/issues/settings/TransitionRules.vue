<script setup lang="ts">
// The rules of one transition: who may take it, what must hold before it
// moves, and what changes after.
import { X } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton } from '@/shared/ui';
import {
  builtinFields,
  newRule,
  ruleKind,
  ruleKinds,
  stageHints,
  stageNames,
  type RuleStage,
  type WorkflowTransition,
} from '@/domain/issues/workflows';
import { useSettings } from './context';

const props = defineProps<{ transition: WorkflowTransition; disabled: boolean }>();
const { config } = useSettings();
const fields = computed(() => [
  ...builtinFields,
  ...(config.data.value?.fields ?? []).map((f) => ({ value: f.id, label: f.name })),
]);
const stages = Object.keys(ruleKinds) as RuleStage[];
function add(stage: RuleStage, e: Event) {
  const select = e.target as HTMLSelectElement;
  if (!select.value) return;
  props.transition[stage].push(newRule(stage, select.value));
  select.value = '';
}
const label = (stage: RuleStage, type: string) =>
  ruleKind(stage, type)?.label ?? `Unsupported rule (${type})`;
</script>

<template>
  <div class="grid gap-5">
    <div v-for="stage in stages" :key="stage">
      <h4 class="text-sm font-semibold text-text">{{ stageNames[stage] }}</h4>
      <p class="mb-2 text-xs text-subtle">{{ stageHints[stage] }}</p>
      <ul class="space-y-1.5">
        <li
          v-for="(rule, i) in transition[stage]"
          :key="i"
          class="flex items-center gap-1.5 rounded-md bg-sunken px-2 py-1.5 text-sm"
        >
          <span class="min-w-0 flex-1">
            <span class="block truncate text-text">{{ label(stage, rule.type) }}</span>
            <select
              v-if="ruleKind(stage, rule.type)?.field"
              v-model="rule.field"
              class="input mt-1 h-7! text-xs"
              :disabled="disabled"
              aria-label="Field"
            >
              <option v-for="f in fields" :key="f.value" :value="f.value">{{ f.label }}</option>
            </select>
            <input
              v-if="ruleKind(stage, rule.type)?.value"
              v-model="rule.value"
              class="input mt-1 h-7! text-xs"
              maxlength="60"
              placeholder="label"
              :disabled="disabled"
              aria-label="Label"
            />
          </span>
          <UiButton
            v-if="!disabled"
            variant="subtle"
            icon
            size="sm"
            aria-label="Remove rule"
            @click="transition[stage].splice(i, 1)"
            ><X :size="14"
          /></UiButton>
        </li>
      </ul>
      <label
        v-if="stage === 'conditions' && transition.conditions.length > 1"
        class="mt-1.5 flex items-center gap-1.5 text-xs text-subtle"
      >
        <input
          v-model="transition.any_condition"
          type="checkbox"
          class="size-3.5 accent-[var(--brand)]"
          :disabled="disabled"
        />
        Any one of these is enough
      </label>
      <p v-if="!transition[stage].length" class="text-xs text-subtlest">
        {{ stage === 'conditions' ? 'Anyone who can edit' : 'Nothing' }}
      </p>
      <select
        v-if="!disabled"
        class="input mt-1.5 h-7! text-xs"
        :aria-label="`Add to ${stageNames[stage]}`"
        @change="add(stage, $event)"
      >
        <option value="">Add…</option>
        <option v-for="k in ruleKinds[stage]" :key="k.type" :value="k.type">{{ k.label }}</option>
      </select>
    </div>
  </div>
</template>
