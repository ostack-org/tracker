<script setup lang="ts">
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Calendar, ChartPie, Columns3, Ellipsis, FileText, Globe, List, ListTodo, Plus, Settings, SquareKanban } from 'lucide-vue-next'
import { post, put } from '@/api/client'
import { org as orgPath, useBoards, useSpace } from '@/api/queries'
import { atLeast, type Board, type BoardType } from '@/api/types'
import Modal from '@/components/Modal.vue'
import Popover from '@/components/Popover.vue'
import SpaceIcon from '@/components/SpaceIcon.vue'

const props = defineProps<{ org: string; space: string }>()
const route = useRoute()
const router = useRouter()
const qc = useQueryClient()
const space = useSpace(() => props.org, () => props.space)
const boards = useBoards(() => props.org, () => props.space)
const canEdit = computed(() => atLeast(space.data.value?.permission, 'edit'))
const base = computed(() => `/${props.org}/spaces/${props.space}`)

// One tab per view: scrum boards give Backlog and Active sprints.
const tabs = computed(() => {
  const bs = boards.data.value ?? []
  const count = (t: BoardType) => bs.filter((b) => b.type === t).length
  const out: { to: string; label: string; icon: unknown; exact?: boolean }[] = [{ to: base.value, label: 'Summary', icon: Globe, exact: true }]
  for (const b of bs) {
    const at = `${base.value}/boards/${b.id}`
    const named = count(b.type) > 1
    if (b.type === 'scrum') {
      out.push({ to: `${at}/backlog`, label: named ? `${b.name} backlog` : 'Backlog', icon: ListTodo, exact: true })
      out.push({ to: at, label: named ? b.name : 'Active sprints', icon: Columns3, exact: true })
    } else if (b.type === 'kanban') out.push({ to: at, label: named ? b.name : 'Board', icon: SquareKanban, exact: true })
    else out.push({ to: at, label: b.name, icon: b.type === 'calendar' ? Calendar : b.type === 'list' ? ChartPie : List, exact: true })
  }
  out.push({ to: `${base.value}/list`, label: 'List', icon: List, exact: true })
  if (space.data.value?.documents_tab) out.push({ to: `${base.value}/docs`, label: 'Documents', icon: FileText })
  return out
})
const isActive = (t: { to: string; exact?: boolean }) => (t.exact ? route.path === t.to : route.path.startsWith(t.to))

const newBoard = ref(false)
const form = ref<{ name: string; type: BoardType | 'docs'; request: string }>({ name: '', type: 'kanban', request: '' })
const createBoard = useMutation({
  mutationFn: async () => {
    if (form.value.type === 'docs') {
      await put(`${orgPath(props.org)}/spaces/${props.space}/documents-tab`, { enabled: true })
      return null
    }
    return post<Board>(`${orgPath(props.org)}/boards`, {
    name: form.value.name || `${space.data.value?.name ?? props.space} ${form.value.type === 'scrum' ? 'sprints' : 'board'}`,
    type: form.value.type, space: props.space, request: form.value.request || undefined,
    })
  },
  onSuccess: (b) => {
    newBoard.value = false
    if (!b) {
      qc.invalidateQueries({ queryKey: ['space'] }); qc.invalidateQueries({ queryKey: ['spaces'] })
      return router.push(`${base.value}/docs`)
    }
    qc.invalidateQueries({ queryKey: ['boards'] })
    router.push(`${base.value}/boards/${b.id}${b.type === 'scrum' ? '/backlog' : ''}`)
  },
})
const types: { value: BoardType | 'docs'; label: string; hint: string; icon: unknown }[] = [
  { value: 'kanban', label: 'Kanban', hint: 'Visualize a continuous flow of work across status columns.', icon: SquareKanban },
  { value: 'scrum', label: 'Scrum', hint: 'Plan work in time-boxed sprints from a backlog.', icon: Columns3 },
  { value: 'list', label: 'List', hint: 'A ranked list of every matching work item.', icon: List },
  { value: 'docs', label: 'Documents', hint: 'Specs, plans and notes in markdown, grouped however you like.', icon: FileText },
]
const options = computed(() => types.filter((t) => t.value !== 'docs' || !space.data.value?.documents_tab))
// The view stays mounted while switching documents.
const viewKey = computed(() => route.path.replace(/\/docs(\/.*)?$/, '/docs'))
</script>

<template>
  <div class="flex h-full flex-col">
    <header class="shrink-0 px-6 pt-5 max-sm:px-4">
      <nav class="mb-1 flex items-center gap-2 text-sm text-subtle" aria-label="Breadcrumb">
        <RouterLink :to="`/${org}/spaces`" class="hover:underline">Spaces</RouterLink><span>/</span>
      </nav>
      <div class="flex items-center gap-2">
        <SpaceIcon v-if="space.data.value" :space="space.data.value" :size="24" />
        <h1 class="truncate text-xl font-semibold text-text">{{ space.data.value?.name ?? space }}</h1>
        <Popover align="end" :width="240">
          <template #trigger><button class="btn btn-subtle btn-icon" aria-label="More actions"><Ellipsis :size="18" /></button></template>
          <template #default="{ close }">
            <p class="px-2.5 pb-1.5 pt-1 text-xs text-subtlest">{{ space.data.value?.key }} · {{ space.data.value?.access }} space · lead {{ space.data.value?.lead?.display_name ?? 'none' }}</p>
            <RouterLink :to="`${base}/settings`" class="menu-item" @click="close()"><Settings :size="16" /> Space settings</RouterLink>
          </template>
        </Popover>
      </div>
      <nav class="-mx-1 mt-3 flex items-center gap-1 overflow-x-auto border-b border-border pb-2" aria-label="Views">
        <RouterLink v-for="t in tabs" :key="t.to" :to="t.to"
          class="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors"
          :class="isActive(t) ? 'bg-selected text-selected-text' : 'text-subtle hover:bg-hover hover:text-text'">
          <component :is="t.icon" :size="16" /> {{ t.label }}
        </RouterLink>
        <button v-if="canEdit" class="btn btn-subtle btn-icon shrink-0" aria-label="Add a view" title="Add a view" @click="newBoard = true"><Plus :size="16" /></button>
      </nav>
    </header>
    <div class="min-h-0 flex-1">
      <p v-if="space.isError.value" class="p-6 text-danger">{{ space.error.value?.message }}</p>
      <RouterView v-else v-slot="{ Component }">
        <component :is="Component" :key="viewKey" />
      </RouterView>
    </div>

    <Modal v-if="newBoard" title="Add a view" @close="newBoard = false">
      <form id="new-board" class="space-y-4" @submit.prevent="createBoard.mutate()">
        <div class="grid gap-2">
          <label v-for="t in options" :key="t.value" class="flex cursor-pointer items-start gap-3 rounded-md border p-3"
            :class="form.type === t.value ? 'border-brand bg-selected' : 'border-border hover:bg-hover'">
            <input v-model="form.type" type="radio" :value="t.value" class="sr-only" />
            <component :is="t.icon" :size="20" class="mt-0.5 text-subtle" />
            <span><span class="block font-semibold text-text">{{ t.label }}</span><span class="text-sm text-subtle">{{ t.hint }}</span></span>
          </label>
        </div>
        <template v-if="form.type !== 'docs'">
        <label class="block"><span class="field-label">Name</span><input v-model="form.name" class="input" :placeholder="`${space.data.value?.name ?? ''} ${form.type === 'scrum' ? 'sprints' : 'board'}`" /></label>
        <label class="block"><span class="field-label">What should it show?</span>
          <input v-model="form.request" class="input" placeholder="Everything in this space" />
          <span class="mt-1 block text-xs text-subtlest">Describe it in your own words; it's kept with the board.</span>
        </label>
        </template>
        <p v-if="createBoard.error.value" class="text-sm text-danger">{{ createBoard.error.value.message }}</p>
      </form>
      <template #footer="{ close }">
        <button class="btn btn-subtle" @click="close">Cancel</button>
        <button class="btn btn-primary" form="new-board" :disabled="createBoard.isPending.value">Create</button>
      </template>
    </Modal>
  </div>
</template>
