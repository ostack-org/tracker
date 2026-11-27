<script setup lang="ts">
// A project or initiative status: the bold dropdown button at the top of the
// details column, or a lozenge in lists. Toned like work item statuses.
import { ChevronDown } from 'lucide-vue-next'
import { computed } from 'vue'
import { initiativeStatuses, projectStatuses, statusLabel, statusTone } from '@/lib/plan'
import Popover from '../Popover.vue'

const props = withDefaults(defineProps<{ status: string; kind?: 'project' | 'initiative'; variant?: 'button' | 'lozenge'; editable?: boolean }>(), { kind: 'project', variant: 'lozenge', editable: false })
const emit = defineEmits<{ change: [status: string] }>()
const tone = computed(() => statusTone(props.status))
const options = computed(() => (props.kind === 'project' ? projectStatuses : initiativeStatuses))
</script>

<template>
  <Popover v-if="variant === 'button' && editable" :width="200">
    <template #trigger><button type="button" class="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-3 text-sm font-medium transition hover:brightness-110"
      :style="{ background: `var(--${tone}-bold)`, color: `var(--${tone}-bold-text)` }">{{ statusLabel(status) }} <ChevronDown :size="16" /></button></template>
    <template #default="{ close }">
      <button v-for="s in options" :key="s.k" type="button" class="menu-item" :aria-selected="status === s.k" @click="close(); emit('change', s.k)">
        <span class="lozenge" :style="{ background: `var(--${statusTone(s.k)}-bg)`, color: `var(--${statusTone(s.k)}-text)` }">{{ s.label }}</span>
      </button>
    </template>
  </Popover>
  <span v-else-if="variant === 'button'" class="inline-flex h-8 items-center rounded-md px-3 text-sm font-medium" :style="{ background: `var(--${tone}-bold)`, color: `var(--${tone}-bold-text)` }">{{ statusLabel(status) }}</span>
  <span v-else class="lozenge" :style="{ background: `var(--${tone}-bg)`, color: `var(--${tone}-text)` }">{{ statusLabel(status) }}</span>
</template>
