<script setup lang="ts">
// The status control: shows the current status and lists the workflow's
// transitions out of it (loaded when opened). As a button it is the large
// coloured control of the issue view; as a lozenge it fits table rows.
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { ApiError, get, post } from '@/api/client'
import { org as orgPath } from '@/api/queries'
import type { Category, Transition } from '@/api/types'
import Popover from './Popover.vue'
import StatusPill from './StatusPill.vue'

const props = withDefaults(defineProps<{
  org: string; issueKey: string; name: string; category: Category | string | undefined
  version?: number; disabled?: boolean; variant?: 'button' | 'lozenge'
}>(), { variant: 'lozenge' })
const emit = defineEmits<{ error: [message: string]; changed: [] }>()
const qc = useQueryClient()
const opened = ref(false)
const transitions = useQuery({
  queryKey: computed(() => ['transitions', props.org, props.issueKey]),
  queryFn: () => get<{ transitions: Transition[] }>(`${orgPath(props.org)}/issues/${props.issueKey}/transitions`).then((r) => r.transitions),
  enabled: opened,
})
const move = useMutation({
  mutationFn: (t: Transition) => post(`${orgPath(props.org)}/issues/${props.issueKey}/transitions`, { transition: t.id, version: props.version }),
  onError: (e) => emit('error', e instanceof ApiError ? e.message : String(e)),
  onSuccess: () => emit('changed'),
  onSettled: () => {
    for (const k of ['issue', 'transitions', 'history', 'comments']) qc.invalidateQueries({ queryKey: [k, props.org, props.issueKey] })
    for (const k of ['cards', 'backlog', 'issues', 'issue']) qc.invalidateQueries({ queryKey: [k] })
  },
})
const tone = computed(() => (props.category === 'done' ? 'done' : props.category === 'in_progress' ? 'prog' : 'todo'))
</script>

<template>
  <Popover v-if="!disabled" :width="200" @open="opened = true">
    <template #trigger="{ open }">
      <button v-if="variant === 'button'" type="button"
        class="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-3 text-sm font-medium transition hover:brightness-110"
        :style="{ background: `var(--${tone}-bold)`, color: `var(--${tone}-bold-text)` }" :aria-expanded="open" :disabled="move.isPending.value">
        {{ name }} <ChevronDown :size="16" :class="open && 'rotate-180'" />
      </button>
      <button v-else type="button" class="inline-flex cursor-pointer items-center rounded-md hover:brightness-110" :aria-expanded="open" :disabled="move.isPending.value">
        <span class="lozenge gap-0.5" :style="{ background: `var(--${tone}-bg)`, color: `var(--${tone}-text)` }">
          {{ name }} <ChevronDown :size="12" :stroke-width="3" />
        </span>
      </button>
    </template>
    <template #default="{ close }">
      <div v-if="transitions.isPending.value" class="px-3 py-2 text-subtlest">Loading…</div>
      <div v-else-if="!transitions.data.value?.length" class="px-3 py-2 text-subtlest">No transitions</div>
      <button v-for="t in transitions.data.value" :key="t.id" type="button" class="menu-item justify-between" @click="close(); move.mutate(t)">
        <span class="truncate">{{ t.name }}</span>
        <StatusPill v-if="t.name !== t.to_status.name" :name="t.to_status.name" :category="t.to_status.category" />
      </button>
    </template>
  </Popover>
  <StatusPill v-else :name="name" :category="category" />
</template>
