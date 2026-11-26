<script setup lang="ts">
// Pick a person from the organization (or nobody).
import { computed, ref } from 'vue'
import { useMembers } from '@/api/queries'
import type { Person } from '@/api/types'
import { useSession } from '@/stores/session'
import Avatar from './Avatar.vue'
import Popover from './Popover.vue'

const props = withDefaults(defineProps<{ org: string; current: Person | null; disabled?: boolean; allowNone?: boolean }>(), { allowNone: true })
const emit = defineEmits<{ pick: [id: string | null] }>()
const session = useSession()
const members = useMembers(() => props.org)
const q = ref('')
const list = computed(() => {
  const t = q.value.trim().toLowerCase()
  const all = members.data.value ?? []
  const me = session.me?.user.id
  return [...all].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : a.display_name.localeCompare(b.display_name)))
    .filter((m) => !t || m.display_name.toLowerCase().includes(t) || m.email.toLowerCase().includes(t))
})
</script>

<template>
  <Popover v-if="!disabled" :width="260" @close="q = ''">
    <template #trigger><slot /></template>
    <template #default="{ close }">
      <div class="px-2 pb-1 pt-1"><input v-model="q" class="input" placeholder="Search people" autofocus /></div>
      <button v-if="allowNone" type="button" class="menu-item" :aria-selected="!current" @click="close(); emit('pick', null)">
        <Avatar :person="null" /> Unassigned
      </button>
      <button v-for="m in list" :key="m.id" type="button" class="menu-item" :aria-selected="current?.id === m.id" @click="close(); emit('pick', m.id)">
        <Avatar :person="m" />
        <span class="min-w-0 flex-1 truncate">{{ m.display_name }}<span v-if="m.kind === 'agent'" class="ml-1 text-xs text-subtlest">agent</span></span>
      </button>
      <p v-if="members.data.value && !list.length" class="px-3 py-2 text-subtlest">No matches</p>
    </template>
  </Popover>
  <slot v-else />
</template>
