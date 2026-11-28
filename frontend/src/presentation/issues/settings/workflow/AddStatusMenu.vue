<script setup lang="ts">
// Puts a status of one category on the workflow: one that exists already,
// or a new one under the typed name.
import { Plus } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { UiPopover, boldTone, type Tone } from '@/shared/ui';

const props = defineProps<{
  label: string;
  tone: Tone;
  /** Statuses of the category not on the workflow yet. */
  options: { id: string; name: string }[];
  /** Every status name in the scope, to tell a new name from an existing one. */
  taken: string[];
}>();
const emit = defineEmits<{ add: [id: string]; create: [name: string] }>();
const query = ref('');
const shown = computed(() =>
  props.options.filter((o) => o.name.toLowerCase().includes(query.value.trim().toLowerCase())),
);
const creatable = computed(() => {
  const q = query.value.trim().toLowerCase();
  return q !== '' && !props.taken.some((n) => n.toLowerCase() === q);
});
function pick(close: () => void, id: string) {
  emit('add', id);
  query.value = '';
  close();
}
function create(close: () => void) {
  if (!creatable.value) return;
  emit('create', query.value.trim());
  query.value = '';
  close();
}
</script>

<template>
  <UiPopover :width="260">
    <template #trigger>
      <button type="button" class="dock-button" :aria-label="`Add a ${label} status`">
        <Plus :size="14" class="text-subtle" />
        <span class="size-2 rounded-full" :style="{ background: boldTone(tone).background }" />
        {{ label }}
      </button>
    </template>
    <template #default="{ close }">
      <p class="px-2.5 pt-1.5 text-xs font-semibold text-subtle">Add a {{ label }} status</p>
      <div class="p-1">
        <input
          v-model="query"
          class="input"
          placeholder="Find or name a new status"
          aria-label="Status name"
          maxlength="60"
          autofocus
          @keydown.enter.prevent="shown.length === 1 ? pick(close, shown[0]!.id) : create(close)"
        />
      </div>
      <button
        v-for="o in shown"
        :key="o.id"
        type="button"
        class="menu-item"
        @click="pick(close, o.id)"
      >
        {{ o.name }}
      </button>
      <button v-if="creatable" type="button" class="menu-item" @click="create(close)">
        <Plus :size="14" class="text-subtle" /> Create “{{ query.trim() }}”
      </button>
      <p v-if="!shown.length && !creatable" class="px-2.5 py-1.5 text-sm text-subtlest">
        Every status here is on the workflow. Type a name to create one.
      </p>
    </template>
  </UiPopover>
</template>
