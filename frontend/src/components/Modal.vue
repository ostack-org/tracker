<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { X } from 'lucide-vue-next'
withDefaults(defineProps<{ title: string; width?: string }>(), { width: '600px' })
const emit = defineEmits<{ close: [] }>()
// Mounted hidden and shown on the next tick so the enter transition runs;
// closing plays the leave transition first and then tells the parent.
const shown = ref(false)
onMounted(() => (shown.value = true))
const close = () => (shown.value = false)
</script>

<template>
  <Teleport to="body">
    <Transition name="modal" :duration="{ enter: 320, leave: 180 }" @after-leave="emit('close')">
      <div v-if="shown" class="modal-blanket fixed inset-0 z-40 flex items-start justify-center overflow-y-auto p-4 pt-[8vh]"
        @mousedown.self="close" @keydown.esc="close">
        <div class="modal-dialog flex max-h-[84vh] w-full flex-col rounded-xl bg-overlay shadow-overlay" :style="{ maxWidth: width }" role="dialog" :aria-label="title">
          <div class="flex items-center justify-between px-6 pb-2 pt-6">
            <h2 class="text-xl font-medium text-text">{{ title }}</h2>
            <button class="btn btn-subtle btn-icon" aria-label="Close" @click="close"><X :size="18" /></button>
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto px-6 py-2"><slot :close="close" /></div>
          <div v-if="$slots.footer" class="flex items-center justify-end gap-2 px-6 pb-6 pt-4"><slot name="footer" :close="close" /></div>
          <div v-else class="pb-4" />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
