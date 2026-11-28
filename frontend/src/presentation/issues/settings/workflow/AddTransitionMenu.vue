<script setup lang="ts">
// Adds a move between two statuses picked from lists, the keyboard-friendly
// way to what dragging between statuses on the canvas does.
import { Spline } from 'lucide-vue-next';
import { ref } from 'vue';
import { UiButton, UiField, UiPopover } from '@/shared/ui';

const props = defineProps<{
  statuses: { id: string; name: string }[];
  /** The selected status, offered as where the move starts. */
  selected: string | null;
}>();
const emit = defineEmits<{ add: [from: string | null, to: string] }>();
/** '' stands for any status. */
const from = ref('');
const to = ref('');
function opened() {
  from.value = props.selected ?? '';
  to.value = props.statuses.find((s) => s.id !== from.value)?.id ?? '';
}
function add(close: () => void) {
  if (!to.value || from.value === to.value) return;
  emit('add', from.value || null, to.value);
  close();
}
</script>

<template>
  <UiPopover :width="280" @open="opened">
    <template #trigger>
      <button type="button" class="dock-button" aria-label="Add a transition">
        <Spline :size="14" class="text-subtle" /> Transition
      </button>
    </template>
    <template #default="{ close }">
      <form class="grid gap-3 p-3" @submit.prevent="add(close)">
        <p class="text-xs font-semibold text-subtle">Let work move</p>
        <UiField label="From">
          <select v-model="from" class="input">
            <option value="">Any status</option>
            <option v-for="s in statuses" :key="s.id" :value="s.id">{{ s.name }}</option>
          </select>
        </UiField>
        <UiField label="To">
          <select v-model="to" class="input">
            <option v-for="s in statuses" :key="s.id" :value="s.id" :disabled="s.id === from">
              {{ s.name }}
            </option>
          </select>
        </UiField>
        <UiButton type="submit" variant="primary" size="sm" :disabled="!to || from === to"
          >Add transition</UiButton
        >
        <p class="text-xs text-subtlest">Or drag from one status's edge to another.</p>
      </form>
    </template>
  </UiPopover>
</template>
