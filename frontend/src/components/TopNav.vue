<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Check, LogOut, Monitor, Moon, PanelLeft, Plus, Search, Settings, Sun, ArrowLeftRight } from 'lucide-vue-next'
import { post } from '@/api/client'
import { org as orgPath } from '@/api/queries'
import type { Card, SearchResult } from '@/api/types'
import { theme, type Theme } from '@/lib/theme'
import { useSession } from '@/stores/session'
import Avatar from './Avatar.vue'
import LogoMark from './LogoMark.vue'
import Popover from './Popover.vue'
import StatusPill from './StatusPill.vue'
import TypeIcon from './TypeIcon.vue'

const props = defineProps<{ org: string; orgName: string }>()
const emit = defineEmits<{ toggleSidebar: []; create: [] }>()
const session = useSession()
const router = useRouter()
const me = computed(() => session.me ? { id: session.me.user.id, display_name: session.me.user.display_name } : null)

// Global search: issue keys and title words, as you type.
const q = ref(''), focused = ref(false), results = ref<Card[]>([]), active = ref(0)
let seq = 0, timer: ReturnType<typeof setTimeout> | undefined
watch(q, (v) => {
  clearTimeout(timer)
  const text = v.trim()
  if (!text) { results.value = []; return }
  timer = setTimeout(async () => {
    const n = ++seq
    try {
      const r = await post<SearchResult>(`${orgPath(props.org)}/search`, { criteria: { text }, limit: 8 })
      if (n === seq) { results.value = r.issues; active.value = 0 }
    } catch { if (n === seq) results.value = [] }
  }, 150)
})
function open(c: Card | undefined) {
  if (!c) return
  router.push({ query: { ...router.currentRoute.value.query, issue: c.key } })
  q.value = ''; (document.activeElement as HTMLElement | null)?.blur()
}
function nav(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') { active.value = Math.min(active.value + 1, results.value.length - 1); e.preventDefault() }
  else if (e.key === 'ArrowUp') { active.value = Math.max(active.value - 1, 0); e.preventDefault() }
  else if (e.key === 'Enter') open(results.value[active.value])
  else if (e.key === 'Escape') (e.target as HTMLElement).blur()
}
const themes: { value: Theme; label: string; icon: unknown }[] = [
  { value: 'light', label: 'Light', icon: Sun }, { value: 'dark', label: 'Dark', icon: Moon }, { value: 'system', label: 'Match system', icon: Monitor },
]
</script>

<template>
  <header class="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
    <div class="flex min-w-0 items-center gap-1 md:w-64">
      <button class="btn btn-subtle btn-icon" aria-label="Toggle sidebar" @click="emit('toggleSidebar')"><PanelLeft :size="18" /></button>
      <RouterLink :to="`/${org}`" class="flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 hover:bg-hover">
        <LogoMark :size="24" /><span class="truncate text-[15px] font-semibold text-text">{{ orgName }}</span>
      </RouterLink>
    </div>

    <div class="relative mx-auto flex min-w-0 flex-1 items-center gap-2 md:max-w-[780px]">
      <div class="relative min-w-0 flex-1">
        <Search :size="16" class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle" />
        <input v-model="q" class="input h-8 rounded-xl border-border pl-8" placeholder="Search" aria-label="Search work items"
          @focus="focused = true" @blur="focused = false" @keydown="nav" />
        <div v-if="focused && q.trim()" class="menu absolute inset-x-0 top-9 max-h-96 overflow-y-auto" @mousedown.prevent>
          <div class="menu-heading">Work items</div>
          <button v-for="(c, i) in results" :key="c.id" type="button" class="menu-item" :aria-selected="i === active" @mouseenter="active = i" @click="open(c)">
            <TypeIcon :type="c.type" />
            <span class="min-w-0 flex-1 truncate">{{ c.title }}</span>
            <span class="key shrink-0 text-subtlest">{{ c.key }}</span>
            <StatusPill :name="c.status.name" :category="c.status.category" />
          </button>
          <p v-if="!results.length" class="px-3 py-2 text-subtlest">No matching work items</p>
        </div>
      </div>
      <button class="btn btn-primary shrink-0 px-2.5 max-sm:w-8 max-sm:px-0" @click="emit('create')"><Plus :size="16" :stroke-width="2.5" /><span class="max-sm:hidden">Create</span></button>
    </div>

    <div class="flex shrink-0 items-center justify-end gap-1 md:w-64">
      <Popover align="end" :width="220">
        <template #trigger><button class="btn btn-subtle btn-icon" aria-label="Settings"><Settings :size="18" /></button></template>
        <template #default="{ close }">
          <div class="menu-heading">Theme</div>
          <button v-for="t in themes" :key="t.value" type="button" class="menu-item" :aria-selected="theme === t.value" @click="theme = t.value; close()">
            <component :is="t.icon" :size="16" /> <span class="flex-1">{{ t.label }}</span><Check v-if="theme === t.value" :size="16" />
          </button>
        </template>
      </Popover>
      <Popover align="end" :width="240">
        <template #trigger><button class="rounded-full p-1 hover:bg-hover" aria-label="Your profile"><Avatar :person="me" :size="24" /></button></template>
        <template #default="{ close }">
          <div class="flex items-center gap-3 px-3 py-2">
            <Avatar :person="me" :size="32" />
            <div class="min-w-0"><div class="truncate font-semibold">{{ session.me?.user.display_name }}</div><div class="truncate text-xs text-subtlest">{{ session.me?.user.email }}</div></div>
          </div>
          <div class="my-1 border-t border-border" />
          <button v-if="session.orgs.length > 1" type="button" class="menu-item" @click="close(); router.push('/')"><ArrowLeftRight :size="16" /> Switch organization</button>
          <button type="button" class="menu-item" @click="close(); session.logout()"><LogOut :size="16" /> Log out</button>
        </template>
      </Popover>
    </div>
  </header>
</template>
