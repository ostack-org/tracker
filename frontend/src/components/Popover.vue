<script setup lang="ts">
// A menu or panel anchored to its trigger. It is drawn on <body> so tables
// and scrolling containers do not clip it, and closes on outside click/Esc.
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = withDefaults(defineProps<{ align?: 'start' | 'end'; width?: number | 'trigger' }>(), { align: 'start' })
const emit = defineEmits<{ open: []; close: [] }>()
const open = ref(false)
const trigger = ref<HTMLElement>()
const panel = ref<HTMLElement>()
const pos = ref({ top: 0, left: 0, minWidth: 0, maxHeight: 400 })

function place() {
  const r = trigger.value?.getBoundingClientRect()
  if (!r) return
  const w = panel.value?.offsetWidth ?? 0, h = panel.value?.offsetHeight ?? 0
  let left = props.align === 'end' ? r.right - w : r.left
  left = Math.max(8, Math.min(left, window.innerWidth - w - 8))
  const below = window.innerHeight - r.bottom - 12, above = r.top - 12
  const up = h > below && above > below
  pos.value = {
    top: up ? Math.max(8, r.top - 4 - Math.min(h, above)) : r.bottom + 4,
    left, minWidth: props.width === 'trigger' ? r.width : (props.width ?? 0), maxHeight: Math.max(160, up ? above : below),
  }
}
function toggle() { open.value ? close() : show() }
async function show() {
  open.value = true
  emit('open')
  await nextTick(); place(); await nextTick(); place()
}
function close() { if (open.value) { open.value = false; emit('close') } }
function outside(e: Event) {
  const t = e.target as Node
  if (!trigger.value?.contains(t) && !panel.value?.contains(t)) close()
}
const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && open.value) { e.stopPropagation(); close() } }
watch(open, (v) => {
  if (v) {
    document.addEventListener('mousedown', outside, true)
    document.addEventListener('keydown', key, true)
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true)
  } else stop()
})
function stop() {
  document.removeEventListener('mousedown', outside, true)
  document.removeEventListener('keydown', key, true)
  window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true)
}
onBeforeUnmount(stop)
defineExpose({ close, show })
</script>

<template>
  <span ref="trigger" class="inline-flex max-w-full" @click.stop="toggle"><slot name="trigger" :open="open" /></span>
  <Teleport to="body">
    <div v-if="open" ref="panel" class="menu fixed overflow-y-auto"
      :style="{ top: `${pos.top}px`, left: `${pos.left}px`, minWidth: `${pos.minWidth}px`, maxHeight: `${pos.maxHeight}px` }"
      @click.stop>
      <slot :close="close" />
    </div>
  </Teleport>
</template>
