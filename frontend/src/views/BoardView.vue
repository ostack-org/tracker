<script setup lang="ts">
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronDown, ChevronRight, Clock, Plus, Settings } from 'lucide-vue-next'
import { ApiError, get, post } from '@/api/client'
import { org as orgPath, useBoard, useCards, useIssueConfig } from '@/api/queries'
import { atLeast, type Card, type Cards, type Column, type Sprint } from '@/api/types'
import { useCardDrag } from '@/composables/dnd'
import { useCardFilter } from '@/composables/cardFilter'
import BoardCard from '@/components/BoardCard.vue'
import BoardSettings from '@/components/BoardSettings.vue'
import CreateIssue from '@/components/CreateIssue.vue'
import FilterBar from '@/components/FilterBar.vue'
import IssueTable from '@/components/IssueTable.vue'
import Modal from '@/components/Modal.vue'
import Popover from '@/components/Popover.vue'
import TypeIcon from '@/components/TypeIcon.vue'

const props = defineProps<{ org: string; space: string; board: string }>()
const qc = useQueryClient()
const route = useRoute(), router = useRouter()
const board = useBoard(() => props.org, () => props.board)
const cards = useCards(() => props.org, () => props.board)
const config = useIssueConfig(() => props.org, () => board.data.value?.space ?? props.space)
const cardProps = computed(() => ({ fields: board.data.value?.settings.card_fields, custom: config.data.value?.fields ?? [] }))
const base = computed(() => `${orgPath(props.org)}/boards/${props.board}`)
const canEdit = computed(() => atLeast(board.data.value?.permission, 'edit'))
const canAdmin = computed(() => atLeast(board.data.value?.permission, 'admin'))
const settingsOpen = ref(false)
const error = ref('')
const newIssue = ref(false)
const open = (key: string) => router.push({ query: { ...route.query, issue: key } })

const all = computed(() => cards.data.value?.cards ?? [])
const f = useCardFilter(all)
const visible = computed(() => all.value.filter(f.match))

// Group by: none, or sub-tasks gathered under their parent (Jira's default).
const groupBy = ref<'none' | 'subtask' | 'assignee'>('subtask')
const groupLabels = { none: 'None', subtask: 'Subtask', assignee: 'Assignee' }

// Each column lists loose cards, then sub-task groups under their parent.
interface Group { parent: { key: string; title: string }; type?: string; cards: Card[] }
const columns = computed(() => {
  const out: Record<string, { loose: Card[]; groups: Group[]; flat: Card[]; count: number }> = {}
  const types = new Map(all.value.map((c) => [c.key, c.type]))
  for (const col of board.data.value?.columns ?? []) {
    const mine = visible.value.filter((c) => c.column_id === col.id)
    const loose: Card[] = [], groups = new Map<string, Group>()
    for (const c of mine) {
      if (groupBy.value === 'subtask' && c.hierarchy_level < 0 && c.parent) {
        const g = groups.get(c.parent.key) ?? { parent: c.parent, type: types.get(c.parent.key), cards: [] }
        g.cards.push(c); groups.set(c.parent.key, g)
      } else loose.push(c)
    }
    const gs = [...groups.values()]
    // flat is the on-screen order, which drop positions are measured against.
    out[col.id] = { loose, groups: gs, flat: [...loose, ...gs.flatMap((g) => g.cards)], count: mine.length }
  }
  return out
})

// Assignee swimlanes.
const lanes = computed(() => {
  if (groupBy.value !== 'assignee') return []
  const m = new Map<string, { id: string; person: Card['assignee']; count: number }>()
  for (const c of visible.value) {
    const id = c.assignee?.id ?? 'none'
    const l = m.get(id) ?? { id, person: c.assignee, count: 0 }
    l.count++; m.set(id, l)
  }
  return [...m.values()].sort((a, b) => (a.id === 'none' ? 1 : b.id === 'none' ? -1 : a.person!.display_name.localeCompare(b.person!.display_name)))
})
const collapsed = ref<Record<string, boolean>>({})
const laneCards = (lane: string, col: string) => columns.value[col]?.flat.filter((c) => (c.assignee?.id ?? 'none') === lane) ?? []

const isDone = (col: Column) => col.statuses.length > 0 && col.statuses.every((s) => s.category === 'done')
const colTone = (col: Column) => (isDone(col) ? 'done' : col.statuses.some((s) => s.category === 'in_progress') ? 'prog' : 'todo')

const drag = useCardDrag()
const move = useMutation({
  mutationFn: (v: { issue: string; column: string; before?: string; after?: string }) => post(`${base.value}/move`, v),
  onError: (e) => { error.value = e instanceof ApiError ? e.message : String(e) },
  onSettled: () => { qc.invalidateQueries({ queryKey: ['cards', props.org, props.board] }); qc.invalidateQueries({ queryKey: ['issue', props.org] }) },
})
function drop(column: string, list: Card[]) {
  const key = drag.dragging.value, at = drag.over.value
  drag.end()
  if (!key || !at) return
  const card = all.value.find((c) => c.key === key)
  if (!card) return
  const pos = drag.neighbours(list, at.index)
  if (card.column_id === column && list.findIndex((c) => c.key === key) === at.index) return
  error.value = ''
  qc.setQueryData<Cards>(['cards', props.org, props.board], (old) => {
    if (!old) return old
    const rest = old.cards.filter((c) => c.key !== key)
    const ref = pos.before ?? pos.after
    let i = ref ? rest.findIndex((c) => c.key === ref) : rest.length
    if (pos.after) i++
    rest.splice(i < 0 ? rest.length : i, 0, { ...card, column_id: column })
    return { ...old, cards: rest }
  })
  move.mutate({ issue: key, column, ...pos })
}
const dropId = (lane: string, col: string) => (lane ? `${lane}:${col}` : col)
function markerAt(id: string, list: Card[], key: string | null) {
  if (drag.over.value?.list !== id) return false
  const rest = list.filter((c) => c.key !== drag.dragging.value)
  const i = key === null ? rest.length : key === drag.dragging.value ? -1 : rest.findIndex((c) => c.key === key)
  return drag.over.value.index === i
}

// Scrum: the active sprint and completing it.
const sprint = computed(() => cards.data.value?.sprint)
const completing = ref(false), moveTo = ref('backlog')
const future = useQuery({
  queryKey: computed(() => ['sprints', props.org, props.board, 'future']),
  queryFn: () => get<{ sprints: Sprint[] }>(`${base.value}/sprints?state=future`).then((r) => r.sprints),
  enabled: completing,
})
const complete = useMutation({
  mutationFn: () => post(`${orgPath(props.org)}/sprints/${sprint.value!.id}/complete`, { move_to: moveTo.value }),
  onSuccess: () => { completing.value = false; qc.invalidateQueries({ queryKey: ['cards'] }); qc.invalidateQueries({ queryKey: ['backlog'] }) },
})
const remaining = computed(() => {
  if (!sprint.value?.end_at) return ''
  const d = Math.ceil((new Date(sprint.value.end_at).getTime() - Date.now()) / 86_400_000)
  return d < 0 ? `${-d} days over` : d === 0 ? 'Ends today' : `${d} day${d === 1 ? '' : 's'} remaining`
})
const unfinished = computed(() => all.value.filter((c) => c.status.category !== 'done').length)
const listMode = computed(() => !['kanban', 'scrum'].includes(board.data.value?.type ?? 'kanban'))
const backlogLink = computed(() => `/${props.org}/spaces/${props.space}/boards/${props.board}/backlog`)
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="flex flex-wrap items-center gap-2 px-6 py-4 max-sm:px-4">
      <FilterBar :f="f" :placeholder="listMode ? 'Search list' : 'Search board'" />
      <div class="ml-auto flex items-center gap-2">
        <span v-if="sprint && remaining" class="flex items-center gap-1 text-sm text-subtle" :title="`${sprint.name}${sprint.goal ? ': ' + sprint.goal : ''}`"><Clock :size="16" /> {{ remaining }}</span>
        <button v-if="sprint && canEdit" class="btn" @click="completing = true">Complete sprint</button>
        <Popover v-if="!listMode" align="end" :width="200">
          <template #trigger="{ open: o }">
            <button class="btn" :class="o && 'btn-selected'">Group: {{ groupLabels[groupBy] }} <ChevronDown :size="16" /></button>
          </template>
          <template #default="{ close }">
            <button v-for="(label, k) in groupLabels" :key="k" type="button" class="menu-item" :aria-selected="groupBy === k" @click="groupBy = k; close()">{{ label }}</button>
          </template>
        </Popover>
        <button v-if="canAdmin" class="btn btn-icon" aria-label="Board settings" title="Board settings" @click="settingsOpen = true"><Settings :size="16" /></button>
        <button v-if="canEdit" class="btn btn-primary" @click="newIssue = true"><Plus :size="16" :stroke-width="2.5" /> Create</button>
      </div>
    </div>

    <p v-if="error" class="mx-6 mb-3 flex items-center gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">{{ error }} <button class="link ml-auto" @click="error = ''">Dismiss</button></p>
    <p v-if="cards.isError.value || board.isError.value" class="px-6 text-danger">{{ (cards.error.value ?? board.error.value)?.message }}</p>

    <div v-if="board.data.value?.type === 'scrum' && cards.data.value && !sprint" class="mx-6 flex flex-col items-center rounded-md border border-border p-12 text-center">
      <p class="mb-1 text-base font-semibold text-text">Get started in the backlog</p>
      <p class="mb-4 max-w-md text-subtle">Plan and start a sprint to see work here.</p>
      <RouterLink :to="backlogLink" class="btn btn-primary">Go to Backlog</RouterLink>
    </div>

    <div v-else-if="listMode" class="min-h-0 flex-1 overflow-auto px-6 pb-6">
      <IssueTable :cards="visible" empty="Nothing matches this list." />
    </div>

    <!-- Swimlanes by assignee. -->
    <div v-else-if="board.data.value && groupBy === 'assignee'" class="min-h-0 flex-1 overflow-auto px-6 pb-6">
      <div class="flex gap-2">
        <div v-for="col in board.data.value.columns" :key="col.id" class="min-w-[270px] flex-1 basis-0 rounded-t-xl bg-column px-3 py-2.5 text-sm font-semibold text-text">
          {{ col.name }} <span class="ml-1">{{ columns[col.id]?.count }}</span>
        </div>
      </div>
      <section v-for="lane in lanes" :key="lane.id" class="mt-2">
        <button class="flex items-center gap-2 rounded-md px-1 py-1.5 text-sm font-semibold text-text hover:bg-hover" @click="collapsed[lane.id] = !collapsed[lane.id]">
          <component :is="collapsed[lane.id] ? ChevronRight : ChevronDown" :size="16" />
          {{ lane.person?.display_name ?? 'Unassigned' }} <span class="font-normal text-subtle">({{ lane.count }} work item{{ lane.count === 1 ? '' : 's' }})</span>
        </button>
        <div v-if="!collapsed[lane.id]" class="flex gap-2">
          <div v-for="col in board.data.value.columns" :key="col.id" class="flex min-h-16 min-w-[270px] flex-1 basis-0 flex-col gap-1 rounded-md bg-column p-1"
            :class="drag.over.value?.list === dropId(lane.id, col.id) && 'outline-2 outline-dashed outline-brand'"
            @dragover="drag.move($event, dropId(lane.id, col.id))" @dragleave="drag.leave" @drop.prevent="drop(col.id, laneCards(lane.id, col.id))">
            <template v-for="c in laneCards(lane.id, col.id)" :key="c.id">
              <div v-if="markerAt(dropId(lane.id, col.id), laneCards(lane.id, col.id), c.key)" class="h-0.5 rounded bg-brand" />
              <div :data-card="c.key" :draggable="canEdit" :class="drag.dragging.value === c.key && 'opacity-40'" @dragstart="drag.start($event, c.key, col.id)" @dragend="drag.end" @click="open(c.key)">
                <BoardCard :card="c" show-parent v-bind="cardProps" />
              </div>
            </template>
            <div v-if="markerAt(dropId(lane.id, col.id), laneCards(lane.id, col.id), null)" class="h-0.5 rounded bg-brand" />
          </div>
        </div>
      </section>
    </div>

    <div v-else-if="board.data.value" class="flex min-h-0 flex-1 gap-2 overflow-x-auto px-6 pb-4 max-sm:px-4">
      <section v-for="col in board.data.value.columns" :key="col.id"
        class="flex min-w-[270px] flex-1 basis-0 flex-col rounded-xl bg-column transition-colors"
        :class="drag.over.value?.list === col.id && 'bg-selected'"
        @dragover="drag.move($event, col.id)" @dragleave="drag.leave" @drop.prevent="drop(col.id, columns[col.id]?.flat ?? [])">
        <div class="flex h-11 shrink-0 items-center gap-2 px-3 text-sm font-semibold text-text">
          <span class="size-2 shrink-0 rounded-full" :style="{ background: `var(--bar-${colTone(col)})` }" />
          <span class="truncate">{{ col.name }}</span>
          <span class="rounded-full px-1.5 text-xs font-medium" :class="col.wip_max && (columns[col.id]?.count ?? 0) > col.wip_max ? 'bg-danger-bg text-danger' : 'bg-neutral text-subtle'">
            {{ columns[col.id]?.count ?? 0 }}<template v-if="col.wip_max"> / {{ col.wip_max }}</template>
          </span>
        </div>
        <div class="flex min-h-24 flex-1 flex-col gap-1 overflow-y-auto px-1 pb-2">
          <template v-for="c in columns[col.id]?.loose" :key="c.id">
            <div v-if="markerAt(col.id, columns[col.id]!.flat, c.key)" class="h-0.5 rounded bg-brand" />
            <div :data-card="c.key" :draggable="canEdit" :class="drag.dragging.value === c.key && 'opacity-40'"
              @dragstart="drag.start($event, c.key, col.id)" @dragend="drag.end" @click="open(c.key)">
              <BoardCard :card="c" show-parent v-bind="cardProps" />
            </div>
          </template>
          <div v-for="g in columns[col.id]?.groups" :key="g.parent.key" class="rounded-lg bg-group p-1">
            <button type="button" class="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left text-xs hover:bg-hover" @click="open(g.parent.key)">
              <TypeIcon :type="g.type ?? 'Story'" :size="14" />
              <span class="key shrink-0 text-subtlest">{{ g.parent.key }}</span>
              <span class="truncate text-text">{{ g.parent.title }}</span>
            </button>
            <div class="flex flex-col gap-1">
              <template v-for="c in g.cards" :key="c.id">
                <div v-if="markerAt(col.id, columns[col.id]!.flat, c.key)" class="h-0.5 rounded bg-brand" />
                <div :data-card="c.key" :draggable="canEdit" :class="drag.dragging.value === c.key && 'opacity-40'"
                  @dragstart="drag.start($event, c.key, col.id)" @dragend="drag.end" @click="open(c.key)">
                  <BoardCard :card="c" v-bind="cardProps" />
                </div>
              </template>
            </div>
          </div>
          <div v-if="markerAt(col.id, columns[col.id]?.flat ?? [], null)" class="h-0.5 rounded bg-brand" />
          <button v-if="canEdit && col === board.data.value.columns[0]" class="btn btn-subtle mt-1 justify-start text-subtle" @click="newIssue = true">
            <Plus :size="16" /> Create
          </button>
        </div>
      </section>
      <p v-if="cards.data.value?.truncated" class="self-end text-xs text-subtlest">Showing the first 1000 work items.</p>
    </div>

    <BoardSettings v-if="settingsOpen && board.data.value" :org="org" :board="board.data.value" @close="settingsOpen = false" />
    <CreateIssue v-if="newIssue && board.data.value" :org="org" :space="board.data.value.space" :spaces="board.data.value.criteria.spaces"
      :board="props.board" :sprint="sprint?.id" @close="newIssue = false" />

    <Modal v-if="completing && sprint" :title="`Complete ${sprint.name}`" width="480px" @close="completing = false">
      <p class="mb-4 text-text">This sprint contains <b>{{ all.length - unfinished }}</b> completed work item{{ all.length - unfinished === 1 ? '' : 's' }} and
        <b>{{ unfinished }}</b> open work item{{ unfinished === 1 ? '' : 's' }}.</p>
      <label v-if="unfinished" class="block"><span class="field-label">Move open work items to</span>
        <select v-model="moveTo" class="input">
          <option value="backlog">Backlog</option>
          <option v-for="s in future.data.value" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </label>
      <p v-if="complete.error.value" class="mt-3 text-sm text-danger">{{ complete.error.value.message }}</p>
      <template #footer="{ close }">
        <button class="btn btn-subtle" @click="close">Cancel</button>
        <button class="btn btn-primary" :disabled="complete.isPending.value" @click="complete.mutate()">Complete sprint</button>
      </template>
    </Modal>
  </div>
</template>
