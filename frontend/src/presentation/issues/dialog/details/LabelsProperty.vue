<script setup lang="ts">
import { X } from 'lucide-vue-next';
import { ref } from 'vue';
import { UiProperty } from '@/shared/ui';
import { normalizeLabel } from '@/domain/issues/labels';
import { useProperty } from './useProperty';

const { issue, canEdit, update } = useProperty();
const draft = ref('');
function add() {
  const label = normalizeLabel(draft.value);
  draft.value = '';
  if (label && !issue.value.labels.includes(label))
    update({ labels: [...issue.value.labels, label] });
}
</script>

<template>
  <UiProperty label="Labels" value-class="py-1">
    <div class="flex flex-wrap items-center gap-1">
      <span
        v-for="l in issue.labels"
        :key="l"
        class="group inline-flex h-5 items-center gap-0.5 rounded-md bg-neutral px-1.5 text-xs text-text"
      >
        {{ l
        }}<button
          v-if="canEdit"
          type="button"
          class="hidden text-subtle group-hover:inline"
          :aria-label="`Remove ${l}`"
          @click="update({ labels: issue.labels.filter((x) => x !== l) })"
        >
          <X :size="12" />
        </button>
      </span>
      <input
        v-if="canEdit"
        v-model="draft"
        class="h-6 min-w-16 flex-1 rounded-md bg-transparent px-1 text-sm outline-none placeholder:text-subtle hover:bg-hover focus:bg-input focus:ring-1 focus:ring-focus"
        :placeholder="issue.labels.length ? 'Add' : 'None'"
        @keydown.enter.prevent="add"
        @blur="add"
      />
      <span v-else-if="!issue.labels.length" class="text-subtle">None</span>
    </div>
  </UiProperty>
</template>
