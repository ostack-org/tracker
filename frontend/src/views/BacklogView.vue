<script setup lang="ts">
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronDown, ChevronRight, Ellipsis, Plus, Settings } from 'lucide-vue-next'
import { ApiError, del, patch, post } from '@/api/client'
import { org as orgPath, useBacklog, useBoard } from '@/api/queries'
import { atLeast, type Backlog, type Card, type Sprint } from '@/api/types'
import { useCardDrag } from '@/composables/dnd'
import { useCardFilter } from '@/composables/cardFilter'
import BacklogRow from '@/components/BacklogRow.vue'
import BoardSettings from '@/components/BoardSettings.vue'
import CreateIssue from '@/components/CreateIssue.vue'
import FilterBar from '@/components/FilterBar.vue'
import Modal from '@/components/Modal.vue'
import Popover from '@/components/Popover.vue'
import TypeIcon from '@/components/TypeIcon.vue'

const props = defineProps<{ org: string; space: string; board: string }>()
const qc = useQueryClient()
const route = useRoute(), router = useRouter()
const board = useBoard(() => props.org, () => props.board)
const backlog = useBacklog(() => props.org, () => props.board)
const o = computed(() => orgPath(props.org))
const canEdit = computed(() => atLeast(board.data.value?.permission, 'edit'))
const canAdmin = computed(() => atLeast(board.data.value?.permission, 'admin'))
const settingsOpen = ref(false)
const error = ref('')
const newIssue = ref(false)
const open = (key: string) => router.push({ query: { ...route.query, issue: key } })

const allCards = computed(() => [...(backlog.data.value?.sprints.flatMap((s) => s.cards) ?? []), ...(backlog.data.value?.backlog ?? [])])
const f = useCardFilter(allCards)
const refresh = () => { qc.invalidateQueries({ queryKey: ['backlog', props.org, props.board] }); qc.invalidateQueries({ queryKey: ['cards'] }) }
const fail = (e: unknown) => { error.value = e instanceof ApiError ? e.message : String(e); refresh() }
const lists = computed(() => [
  ...(backlog.data.value?.sprints ?? []).map((s) => ({ id: s.sprint.id, sprint: s.sprint as Sprint | null, all: s.cards, cards: s.cards.filter(f.match) })),
  { id: 'backlog', sprint: null, all: backlog.data.value?.backlog ?? [], cards: (backlog.data.value?.backlog ?? []).filter(f.match) },
])
const cardsOf = (list: string) => lists.value.find((l) => l.id === list)?.cards ?? []
const counts = (cs: Card[]) => ({
  todo: cs.filter((c) => c.status.category === 'todo').length,
  prog: cs.filter((c) => c.status.category === 'in_progress').length,
  done: cs.filter((c) => c.status.category === 'done').length,
})
const collapsed = ref<Record<string, boolean>>({})

// Dropping changes sprint membership if needed, then the rank.
const drag = useCardDrag()
const dropMut = useMutation({
  mutationFn: async (v: { key: string; from: string; to: string; before?: string; after?: string }) => {
    if (v.from !== v.to) {
      if (v.to === 'backlog') await post(`${o.value}/boards/${props.board}/backlog/issues`, { issues: [v.key] })
      else await post(`${o.value}/sprints/${v.to}/issues`, { issues: [v.key] })
    }
    if (v.before || v.after) await post(`${o.value}/rank`, { issues: [v.key], before: v.before, after: v.after })
  },
  onError: fail,
  onSettled: refresh,
})
function drop(to: string) {
  const key = drag.dragging.value, from = drag.from.value, at = drag.over.value
  drag.end()
  if (!key || !from || !at) return
  const list = cardsOf(to)
  if (from === to && list.findIndex((c) => c.key === key) === at.index) return
  const pos = drag.neighbours(list, at.index)
  error.value = ''
  qc.setQueryData<Backlog>(['backlog', props.org, props.board], (old) => {
    if (!old) return old
    const card = [...old.backlog, ...old.sprints.flatMap((s) => s.cards)].find((c) => c.key === key)!
    const strip = (cs: Card[]) => cs.filter((c) => c.key !== key)
    const place = (cs: Card[]) => {
      const out = strip(cs), ref = pos.before ?? pos.after
      let i = ref ? out.findIndex((c) => c.key === ref) : out.length
      if (pos.after) i++
      out.splice(i < 0 ? out.length : i, 0, card)
      return out
    }
    return {
      ...old,
      backlog: to === 'backlog' ? place(old.backlog) : strip(old.backlog),
      sprints: old.sprints.map((s) => ({ ...s, cards: s.sprint.id === to ? place(s.cards) : strip(s.cards) })),
    }
  })
  dropMut.mutate({ key, from, to, ...pos })
}
function markerAt(list: string, key: string | null) {
  if (drag.over.value?.list !== list) return false
  const rest = cardsOf(list).filter((c) => c.key !== drag.dragging.value)
  const i = key === null ? rest.length : key === drag.dragging.value ? -1 : rest.findIndex((c) => c.key === key)
  return drag.over.value.index === i
}

const createSprint = useMutation({ mutationFn: () => post(`${o.value}/boards/${props.board}/sprints`), onSuccess: refresh, onError: fail })
const deleteSprint = useMutation({ mutationFn: (id: string) => del(`${o.value}/sprints/${id}`), onSuccess: refresh, onError: fail })

const starting = ref<Sprint | null>(null), editing = ref(false)
const startForm = ref({ name: '', goal: '', weeks: 2 })
function askStart(s: Sprint, edit = false) { starting.value = s; editing.value = edit; startForm.value = { name: s.name, goal: s.goal ?? '', weeks: 2 } }
const start = useMutation({
  mutationFn: async () => {
    const s = starting.value!, fm = startForm.value
    if (fm.name !== s.name || fm.goal !== (s.goal ?? '')) await patch(`${o.value}/sprints/${s.id}`, { name: fm.name, goal: fm.goal })
    if (editing.value) return
    const now = new Date()
    await post(`${o.value}/sprints/${s.id}/start`, { start_at: now.toISOString(), end_at: new Date(now.getTime() + fm.weeks * 7 * 86_400_000).toISOString() })
  },
  onSuccess: () => {
    const wasEdit = editing.value
    starting.value = null; refresh()
    if (!wasEdit) router.push(`/${props.org}/spaces/${props.space}/boards/${props.board}`)
  },
  onError: (e) => { error.value = e instanceof ApiError ? e.message : String(e) },
})

// Inline create at the bottom of a list: a task in the board's space.
const adding = ref<string | null>(null), quick = ref(''), quickType = ref('Task')
const quickAdd = useMutation({
  mutationFn: async (list: string) => {
    const i = await post<{ key: string }>(`${o.value}/spaces/${board.data.value!.space}/issues`, { title: quick.value.trim(), type: quickType.value })
    if (list !== 'backlog') await post(`${o.value}/sprints/${list}/issues`, { issues: [i.key] })
  },
  onSuccess: () => { quick.value = ''; refresh() },
  onError: fail,
})
const hasActive = computed(() => backlog.data.value?.sprints.some((s) => s.sprint.state === 'active'))
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '')
const boardLink = computed(() => `/${props.org}/spaces/${props.space}/boards/${props.board}`)
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="flex items-center gap-2 px-6 py-4 max-sm:px-4">
      <FilterBar :f="f" placeholder="Search backlog" />
      <div class="ml-auto flex items-center gap-2">
        <button v-if="canAdmin" class="btn btn-icon" aria-label="Board settings" title="Board settings" @click="settingsOpen = true"><Settings :size="16" /></button>
        <button v-if="canEdit" class="btn btn-primary" @click="newIssue = true"><Plus :size="16" :stroke-width="2.5" /> Create</button>
      </div>
    </div>
    <div class="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 pb-8 max-sm:px-4">
      <p v-if="error" class="flex items-center gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">{{ error }} <button class="link ml-auto" @click="error = ''">Dismiss</button></p>
      <p v-if="backlog.isError.value" class="text-danger">{{ backlog.error.value?.message }}</p>
      <div v-if="backlog.isPending.value" class="text-subtlest">Loading…</div>

      <section v-for="l in lists" :key="l.id" class="rounded-lg p-2" :class="l.sprint ? 'bg-sunken' : 'bg-sunken'"
        @dragover="drag.move($event, l.id)" @dragleave="drag.leave" @drop.prevent="drop(l.id)">
        <header class="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 pl-1">
          <button class="btn btn-subtle btn-icon btn-sm w-6" :aria-label="collapsed[l.id] ? 'Expand' : 'Collapse'" @click="collapsed[l.id] = !collapsed[l.id]">
            <component :is="collapsed[l.id] ? ChevronRight : ChevronDown" :size="16" />
          </button>
          <h2 class="font-semibold text-text">{{ l.sprint?.name ?? 'Backlog' }}</h2>
          <span v-if="l.sprint?.start_at" class="text-sm text-subtle">{{ fmt(l.sprint.start_at) }} – {{ fmt(l.sprint.end_at) }}</span>
          <span class="text-sm text-subtle">({{ l.all.length }} work item{{ l.all.length === 1 ? '' : 's' }})</span>
          <span v-if="l.sprint?.goal" class="min-w-0 truncate text-sm text-subtlest">{{ l.sprint.goal }}</span>
          <div class="ml-auto flex items-center gap-1">
            <span class="lozenge min-w-5 justify-center rounded-full" style="background: var(--todo-bg); color: var(--todo-text)" title="To do">{{ counts(l.all).todo }}</span>
            <span class="lozenge min-w-5 justify-center rounded-full" style="background: var(--prog-bg); color: var(--prog-text)" title="In progress">{{ counts(l.all).prog }}</span>
            <span class="lozenge min-w-5 justify-center rounded-full" style="background: var(--done-bg); color: var(--done-text)" title="Done">{{ counts(l.all).done }}</span>
            <template v-if="canEdit">
              <template v-if="l.sprint">
                <button v-if="l.sprint.state === 'future'" class="btn ml-1" :disabled="hasActive || !l.all.length"
                  :title="hasActive ? 'Complete the active sprint first' : !l.all.length ? 'Add work items to start this sprint' : ''" @click="askStart(l.sprint)">Start sprint</button>
                <RouterLink v-else :to="boardLink" class="btn ml-1">Complete sprint</RouterLink>
                <Popover align="end" :width="180">
                  <template #trigger><button class="btn btn-subtle btn-icon" aria-label="Sprint actions"><Ellipsis :size="16" /></button></template>
                  <template #default="{ close }">
                    <button type="button" class="menu-item" @click="close(); askStart(l.sprint!, true)">Edit sprint</button>
                    <button v-if="l.sprint.state === 'future'" type="button" class="menu-item" @click="close(); deleteSprint.mutate(l.sprint!.id)">Delete sprint</button>
                  </template>
                </Popover>
              </template>
              <button v-else class="btn ml-1" :disabled="createSprint.isPending.value" @click="createSprint.mutate()">Create sprint</button>
            </template>
          </div>
        </header>
        <div v-if="!collapsed[l.id]" class="mt-1">
          <div class="overflow-hidden rounded-md border border-border" :class="drag.over.value?.list === l.id && 'border-brand'">
            <template v-for="c in l.cards" :key="c.id">
              <div v-if="markerAt(l.id, c.key)" class="h-0.5 bg-brand" />
              <div :data-card="c.key" :draggable="canEdit" :class="drag.dragging.value === c.key && 'opacity-40'" @dragstart="drag.start($event, c.key, l.id)" @dragend="drag.end" @click="open(c.key)">
                <BacklogRow :card="c" :org="org" :can-edit="canEdit" @error="(m) => (error = m)" />
              </div>
            </template>
            <div v-if="markerAt(l.id, null)" class="h-0.5 bg-brand" />
            <div v-if="!l.cards.length" class="border-2 border-dashed border-border bg-surface px-3 py-5 text-center text-sm text-subtle">
              <template v-if="f.active.value">No work items match your filters</template>
              <template v-else-if="l.sprint">Plan your sprint: drag work items here from the backlog, or create new ones.</template>
              <template v-else>Your backlog is empty.</template>
            </div>
          </div>
          <form v-if="canEdit && adding === l.id" class="mt-1 flex items-center gap-2 rounded-md border-2 border-focus bg-surface px-2" @submit.prevent="quick.trim() && quickAdd.mutate(l.id)">
            <select v-model="quickType" class="h-9 bg-transparent text-sm text-text outline-none" aria-label="Work type">
              <option>Task</option><option>Story</option><option>Bug</option>
            </select>
            <TypeIcon :type="quickType" />
            <input v-model="quick" class="h-9 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-subtlest" placeholder="What needs to be done?" maxlength="255" autofocus
              @keydown.esc="adding = null" @blur="!quick.trim() && (adding = null)" />
          </form>
          <button v-else-if="canEdit" class="btn btn-subtle mt-1 w-full justify-start" @click="adding = l.id; quick = ''"><Plus :size="16" /> Create</button>
        </div>
      </section>
    </div>

    <BoardSettings v-if="settingsOpen && board.data.value" :org="org" :board="board.data.value" @close="settingsOpen = false" />
    <CreateIssue v-if="newIssue && board.data.value" :org="org" :space="board.data.value.space" :spaces="board.data.value.criteria.spaces" :board="props.board" @close="newIssue = false" />

    <Modal v-if="starting" :title="editing ? `Edit sprint: ${starting.name}` : 'Start sprint'" width="520px" @close="starting = null">
      <form id="start-sprint" class="space-y-4" @submit.prevent="start.mutate()">
        <p v-if="!editing" class="text-text"><b>{{ lists.find((l) => l.id === starting!.id)?.all.length ?? 0 }}</b> work items will be included in this sprint.</p>
        <label class="block"><span class="field-label">Sprint name <span class="text-danger">*</span></span><input v-model="startForm.name" class="input" required /></label>
        <label v-if="!editing" class="block"><span class="field-label">Duration</span>
          <select v-model.number="startForm.weeks" class="input"><option v-for="w in [1, 2, 3, 4]" :key="w" :value="w">{{ w }} week{{ w > 1 ? 's' : '' }}</option></select>
        </label>
        <label class="block"><span class="field-label">Sprint goal</span><textarea v-model="startForm.goal" rows="3" class="input" /></label>
        <p v-if="start.error.value" class="text-sm text-danger">{{ start.error.value.message }}</p>
      </form>
      <template #footer="{ close }">
        <button class="btn btn-subtle" @click="close">Cancel</button>
        <button class="btn btn-primary" form="start-sprint" :disabled="start.isPending.value">{{ editing ? 'Update' : 'Start' }}</button>
      </template>
    </Modal>
  </div>
</template>
