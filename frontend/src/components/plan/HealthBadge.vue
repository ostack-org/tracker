<script setup lang="ts">
// Health as a lozenge: on track, at risk, off track.
import { computed } from 'vue'
import type { Health } from '@/api/types'
import { health } from '@/lib/plan'
const props = defineProps<{ health: Health | null | undefined; empty?: string }>()
const h = computed(() => health(props.health))
const style = computed(() => ({
  on_track: { background: 'var(--done-bg)', color: 'var(--done-text)' },
  at_risk: { background: 'var(--prog-bg)', color: 'var(--prog-text)' },
  off_track: { background: 'var(--danger-bg)', color: 'var(--danger)' },
})[props.health ?? 'on_track'])
</script>

<template>
  <span v-if="h" class="lozenge" :style="style"><span class="size-1.5 shrink-0 rounded-full bg-current" />{{ h.label }}</span>
  <span v-else-if="empty" class="text-sm text-subtlest">{{ empty }}</span>
</template>
