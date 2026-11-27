<script setup lang="ts">
// Done in green, started in amber, the rest grey.
import { computed } from 'vue'
import type { Progress } from '@/api/types'
import { percent } from '@/lib/plan'
const props = withDefaults(defineProps<{ progress: Progress; label?: boolean }>(), { label: true })
const w = (n: number) => (props.progress.total ? `${(n / props.progress.total) * 100}%` : '0%')
const pct = computed(() => percent(props.progress))
</script>

<template>
  <div class="flex items-center gap-2" :title="`${progress.done} of ${progress.total} done, ${progress.started} in progress`">
    <div class="flex h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-[var(--bar-todo)]">
      <div class="h-full bg-[var(--bar-done)]" :style="{ width: w(progress.done) }" />
      <div class="h-full bg-[var(--bar-prog)]" :style="{ width: w(progress.started) }" />
    </div>
    <span v-if="label" class="w-9 shrink-0 text-right text-xs tabular-nums text-subtle">{{ pct }}%</span>
  </div>
</template>
