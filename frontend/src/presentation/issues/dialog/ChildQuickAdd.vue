<script setup lang="ts">
import { CornerDownLeft, Plus } from 'lucide-vue-next';
import { computed, nextTick, ref, watch } from 'vue';
import TypeIcon from '../marks/TypeIcon.vue';
import { useDialog } from './context';

defineProps<{ divided: boolean }>();
const { children, addChild } = useDialog();
const { adding, draft, submit, cancel, leave, focusRequest } = children;
const kind = computed(() => children.kind.value);
const pending = computed(() => children.create.isPending.value);
const input = ref<HTMLInputElement>();
// Immediate: the field may mount because it was just asked for.
watch(
  focusRequest,
  async () => {
    await nextTick();
    input.value?.focus();
  },
  { immediate: true },
);
</script>

<template>
  <form
    v-if="adding"
    class="flex h-10 items-center gap-2 bg-input pl-3 pr-2 shadow-[inset_0_0_0_1px_var(--focus)]"
    :class="{ 'border-t border-border': divided }"
    @submit.prevent="submit"
  >
    <TypeIcon :type="kind.type" />
    <input
      ref="input"
      v-model="draft"
      maxlength="255"
      placeholder="What needs to be done?"
      :aria-label="`New ${kind.noun} summary`"
      class="h-full min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-subtlest"
      style="outline: none"
      @keydown.esc.stop.prevent="cancel"
      @blur="leave"
    />
    <button
      type="submit"
      class="grid size-6 place-items-center rounded-md border border-border text-subtle transition-colors enabled:hover:bg-hover enabled:hover:text-text disabled:opacity-60"
      :class="draft.trim() && 'border-focus text-text'"
      :disabled="!draft.trim() || pending"
      aria-label="Create"
      title="Create (Enter)"
      @mousedown.prevent
    >
      <CornerDownLeft :size="14" />
    </button>
  </form>
  <button
    v-else
    type="button"
    class="flex h-10 w-full items-center gap-2 pl-3 text-left text-sm text-subtle hover:bg-hover hover:text-text"
    :class="{ 'border-t border-border': divided }"
    @click="addChild"
  >
    <Plus :size="16" /> Add {{ kind.noun }}
  </button>
</template>
