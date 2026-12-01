<script setup lang="ts">
// A dialog that takes the whole window, for editors that need the room.
// `canClose` may keep it open, say to ask about unsaved changes first.
import { useEnterLeave } from './useEnterLeave';

const props = defineProps<{
  title: string;
  canClose?: () => boolean | Promise<boolean>;
}>();
const emit = defineEmits<{ close: [] }>();
const { shown, close: leave } = useEnterLeave();
const close = async () => {
  if (!props.canClose || (await props.canClose())) leave();
};
defineExpose({ close });
</script>

<template>
  <Teleport to="body">
    <Transition name="modal" :duration="{ enter: 320, leave: 180 }" @after-leave="emit('close')">
      <div
        v-if="shown"
        class="modal-dialog fixed inset-0 z-40 flex flex-col bg-surface"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        @keydown.esc.prevent="close"
      >
        <slot :close="close" />
      </div>
    </Transition>
  </Teleport>
</template>
