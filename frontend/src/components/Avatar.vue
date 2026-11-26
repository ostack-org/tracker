<script setup lang="ts">
import { computed } from 'vue'
import { User } from 'lucide-vue-next'
import type { Person } from '@/api/types'

const props = withDefaults(defineProps<{ person: Person | null | undefined; size?: number }>(), { size: 24 })
const initials = computed(() => (props.person?.display_name ?? '?').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase())
// A stable colour per person from a fixed palette.
const palette = ['--c-blue', '--c-purple', '--c-green', '--c-orange', '--c-cyan', '--c-pink', '--c-teal', '--c-red', '--c-yellow'].map((v) => `var(${v})`)
const bg = computed(() => palette[[...(props.person?.id ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % palette.length])
</script>

<template>
  <span v-if="person" :title="person.display_name"
    class="inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-[var(--on-accent)]"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.max(9, Math.round(size * 0.4))}px`, background: bg }">{{ initials }}</span>
  <span v-else title="Unassigned" class="inline-flex shrink-0 items-center justify-center rounded-full bg-neutral-hover text-subtle"
    :style="{ width: `${size}px`, height: `${size}px` }"><User :size="Math.round(size * 0.62)" :stroke-width="2.2" /></span>
</template>
