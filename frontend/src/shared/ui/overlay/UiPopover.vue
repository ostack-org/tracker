<script setup lang="ts">
// A menu or panel anchored to its trigger. It is drawn on <body> so tables
// and scrolling containers do not clip it, and closes on outside click/Esc.
import { ref } from 'vue';
import { useAnchoredPanel } from './useAnchoredPanel';

const props = withDefaults(defineProps<{ align?: 'start' | 'end'; width?: number | 'trigger' }>(), {
  align: 'start',
});
const emit = defineEmits<{ open: []; close: [] }>();
const trigger = ref<HTMLElement>();
const panel = ref<HTMLElement>();
const { open, position, toggle, show, close } = useAnchoredPanel(trigger, panel, () => props, {
  opened: () => emit('open'),
  closed: () => emit('close'),
});
defineExpose({ close, show });
</script>

<template>
  <span ref="trigger" class="inline-flex max-w-full" @click.stop="toggle"
    ><slot name="trigger" :open="open"
  /></span>
  <Teleport to="body">
    <div
      v-if="open"
      ref="panel"
      class="menu fixed overflow-y-auto"
      :style="{
        top: `${position.top}px`,
        left: `${position.left}px`,
        minWidth: `${position.minWidth}px`,
        maxHeight: `${position.maxHeight}px`,
      }"
      @click.stop
    >
      <slot :close="close" />
    </div>
  </Teleport>
</template>
