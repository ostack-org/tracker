<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import { ChevronDown, ChevronRight, CircleUser, Columns3, FileText, LayoutGrid, List, Plus, SquareKanban, Box, Target } from 'lucide-vue-next'
import { useBoards, useSpaces } from '@/api/queries'
import SpaceIcon from './SpaceIcon.vue'

const props = defineProps<{ org: string }>()
const emit = defineEmits<{ newSpace: [] }>()
const route = useRoute()
const spaces = useSpaces(() => props.org)
const boards = useBoards(() => props.org)
const spacesOpen = ref(true)
const expanded = ref<Record<string, boolean>>({})
const isOpen = (key: string) => expanded.value[key] ?? route.params.space === key
const here = (path: string, exact = false) => (exact ? route.path === path : route.path === path || route.path.startsWith(path + '/'))
const boardIcon = (t: string) => (t === 'scrum' ? Columns3 : t === 'kanban' ? SquareKanban : List)
</script>

<template>
  <nav class="flex h-full w-64 shrink-0 flex-col overflow-y-auto border-r border-border bg-nav px-2 py-3 text-sm text-subtle" aria-label="Main">
    <RouterLink :to="`/${org}`" class="nav-item" :class="here(`/${org}`, true) && 'nav-active'"><CircleUser :size="18" /> For you</RouterLink>
    <RouterLink :to="`/${org}/projects`" class="nav-item" :class="here(`/${org}/projects`) && 'nav-active'"><Box :size="18" /> Projects</RouterLink>
    <RouterLink :to="`/${org}/initiatives`" class="nav-item" :class="here(`/${org}/initiatives`) && 'nav-active'"><Target :size="18" /> Initiatives</RouterLink>

    <div class="group mt-1 flex items-center">
      <button class="nav-item flex-1" :aria-expanded="spacesOpen" @click="spacesOpen = !spacesOpen">
        <LayoutGrid :size="18" /> <span class="flex-1 text-left">Spaces</span>
      </button>
      <button class="btn btn-subtle btn-icon btn-sm invisible text-subtlest group-hover:visible focus-visible:visible" aria-label="Create space" title="Create space" @click="emit('newSpace')"><Plus :size="16" /></button>
      <button class="btn btn-subtle btn-icon btn-sm text-subtlest" :aria-expanded="spacesOpen" :aria-label="spacesOpen ? 'Collapse spaces' : 'Expand spaces'" @click="spacesOpen = !spacesOpen">
        <component :is="spacesOpen ? ChevronDown : ChevronRight" :size="16" />
      </button>
    </div>
    <div v-if="spacesOpen" class="ml-3">
      <div class="px-3 pb-1 pt-3 text-xs font-semibold text-subtlest">Recent</div>
      <template v-for="s in spaces.data.value" :key="s.key">
        <div class="group flex items-center">
          <RouterLink :to="`/${org}/spaces/${s.key}`" class="nav-item flex-1 py-1" :class="here(`/${org}/spaces/${s.key}`, true) && 'nav-active'">
            <SpaceIcon :space="s" :size="20" /><span class="truncate">{{ s.name }}</span>
          </RouterLink>
          <button class="btn btn-subtle btn-icon btn-sm text-subtlest" :aria-label="isOpen(s.key) ? 'Collapse' : 'Expand'" @click="expanded[s.key] = !isOpen(s.key)">
            <component :is="isOpen(s.key) ? ChevronDown : ChevronRight" :size="16" />
          </button>
        </div>
        <div v-if="isOpen(s.key)" class="ml-4 border-l border-border pl-2">
          <RouterLink v-for="b in boards.data.value?.filter((b) => b.space === s.key)" :key="b.id" :to="`/${org}/spaces/${s.key}/boards/${b.id}`"
            class="nav-item py-1" :class="here(`/${org}/spaces/${s.key}/boards/${b.id}`) && 'nav-active'">
            <component :is="boardIcon(b.type)" :size="16" /><span class="truncate">{{ b.name }}</span>
          </RouterLink>
          <RouterLink :to="`/${org}/spaces/${s.key}/list`" class="nav-item py-1" :class="here(`/${org}/spaces/${s.key}/list`) && 'nav-active'">
            <List :size="16" /><span>List</span>
          </RouterLink>
          <RouterLink v-if="s.documents_tab" :to="`/${org}/spaces/${s.key}/docs`" class="nav-item py-1" :class="here(`/${org}/spaces/${s.key}/docs`) && 'nav-active'">
            <FileText :size="16" /><span>Documents</span>
          </RouterLink>
        </div>
      </template>
      <RouterLink :to="`/${org}/spaces`" class="nav-item mt-1" :class="here(`/${org}/spaces`, true) && 'nav-active'">
        <span class="w-5" /> View all spaces
      </RouterLink>
    </div>
  </nav>
</template>

<style scoped>
@reference '../style.css';
.nav-item { @apply relative flex min-h-8 cursor-pointer items-center gap-2.5 rounded-md px-3 font-medium text-subtle hover:bg-hover hover:text-text; }
.nav-active { @apply bg-selected text-selected-text hover:bg-selected-hover hover:text-selected-text; }
</style>
