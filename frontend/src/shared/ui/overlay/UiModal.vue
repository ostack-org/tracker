<script setup lang="ts">
import { X } from 'lucide-vue-next';
import UiButton from '../button/UiButton.vue';
import { useEnterLeave } from './useEnterLeave';

// sm: a question or a short form. md: most forms. lg: forms with columns or tabs.
const props = withDefaults(defineProps<{ title: string; size?: 'sm' | 'md' | 'lg' }>(), {
  size: 'md',
});
const widths = { sm: 'max-w-[480px]', md: 'max-w-[600px]', lg: 'max-w-[760px]' };
const emit = defineEmits<{ close: [] }>();
const { shown, close } = useEnterLeave();
</script>

<template>
  <Teleport to="body">
    <Transition name="modal" :duration="{ enter: 320, leave: 180 }" @after-leave="emit('close')">
      <div
        v-if="shown"
        class="modal-blanket fixed inset-0 z-40 flex items-start justify-center overflow-y-auto p-4 pt-[8vh]"
        @mousedown.self="close"
        @keydown.esc.prevent="close"
      >
        <div
          class="modal-dialog flex max-h-[84vh] w-full flex-col rounded-xl bg-overlay shadow-overlay outline-none"
          :class="widths[props.size]"
          role="dialog"
          tabindex="-1"
          :aria-label="title"
        >
          <div class="flex items-center justify-between px-6 pb-2 pt-6">
            <h2 class="page-title">{{ title }}</h2>
            <UiButton variant="subtle" icon aria-label="Close" @click="close"
              ><X :size="18"
            /></UiButton>
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto px-6 py-2"><slot :close="close" /></div>
          <div v-if="$slots.footer" class="flex items-center justify-end gap-2 px-6 pb-6 pt-4">
            <slot name="footer" :close="close" />
          </div>
          <div v-else class="pb-4" />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
