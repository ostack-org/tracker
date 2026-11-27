<script setup lang="ts">
// The create dialog: space, work type, summary and the common fields.
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { ChevronDown } from 'lucide-vue-next'
import { computed, ref, watch, defineAsyncComponent } from 'vue'
import { get, post } from '@/api/client'
import { org as orgPath, useBoards, useIssueConfig, useLayout, useMembers, useSearch, useSpaces } from '@/api/queries'
import type { Board, FieldValue, Issue, Sprint } from '@/api/types'
import { useSession } from '@/stores/session'
import Avatar from './Avatar.vue'
import FieldEditor from './FieldEditor.vue'
import Modal from './Modal.vue'
import PriorityIcon from './PriorityIcon.vue'
import SpaceIcon from './SpaceIcon.vue'
import TypeIcon from './TypeIcon.vue'
import UserPicker from './UserPicker.vue'
const RichText = defineAsyncComponent(() => import('./RichText.vue'))

const props = defineProps<{ org: string; space: string; spaces?: string[]; board?: string; sprint?: string; parent?: string; type?: string }>()
const emit = defineEmits<{ close: []; created: [issue: Issue] }>()
const qc = useQueryClient()
const session = useSession()
const allSpaces = useSpaces(() => props.org)
const members = useMembers(() => props.org)
const spaceOptions = computed(() => (allSpaces.data.value ?? []).filter((s) => (props.spaces?.length ? props.spaces.includes(s.key) : s.permission === 'edit' || s.permission === 'admin')))
const space = ref(props.space || props.spaces?.[0] || '')
watch(spaceOptions, (o) => { if (!space.value && o[0]) space.value = o[0].key }, { immediate: true })
const config = useIssueConfig(() => props.org, space)

const blank = () => ({ title: '', description: '', type: props.type ?? 'Task', priority: 'Medium', parent: props.parent ?? '', assignee: null as string | null, labels: '', start: '', due: '', fields: {} as Record<string, FieldValue> })
const form = ref(blank())
watch(() => config.data.value, (c) => {
  if (c && !c.issue_types.some((t) => t.name === form.value.type)) form.value.type = c.issue_types.find((t) => t.hierarchy_level === 0)?.name ?? ''
})
// The space's layout decides which optional fields the form offers.
const layout = useLayout(() => props.org, space)
const shown = (key: string) => !layout.data.value?.items.some((it) => it.key === key && it.hidden)
const customFields = computed(() => {
  const l = layout.data.value
  return l ? l.items.filter((it) => !it.hidden).flatMap((it) => l.fields.filter((f) => f.id === it.key)) : []
})
watch(space, () => { form.value.fields = {} })
const level = computed(() => config.data.value?.issue_types.find((t) => t.name === form.value.type)?.hierarchy_level ?? 0)
// Parents: epics for standard work, standard work for sub-tasks.
const candidates = useSearch(() => props.org, () => ({ spaces: [space.value], status_categories: ['todo', 'in_progress'] }), 300)
const parentOptions = computed(() => (candidates.data.value ?? []).filter((c) => c.hierarchy_level === level.value + 1))
const assignee = computed(() => members.data.value?.find((m) => m.id === form.value.assignee) ?? null)
// Where it lands: a board of the space and, on scrum boards, a sprint or the
// backlog. Boards pick up work through their filters; only sprints are assigned.
const boardId = ref(props.board ?? ''), sprintId = ref(props.sprint ?? '')
const spaceBoards = useBoards(() => props.org, space)
const picked = useQuery({
  queryKey: computed(() => ['board', props.org, boardId.value]),
  queryFn: () => get<Board>(`${orgPath(props.org)}/boards/${boardId.value}`),
  enabled: computed(() => !!boardId.value),
})
const board = computed(() => (boardId.value ? picked.data.value : undefined))
const boardOptions = computed(() => {
  const list = spaceBoards.data.value ?? [], b = board.value
  // A board spanning several spaces may be homed elsewhere; keep it selectable.
  return b && !list.some((x) => x.id === b.id) && b.criteria.spaces?.includes(space.value) ? [...list, b] : list
})
watch(space, () => { boardId.value = ''; sprintId.value = '' })
const sprints = useQuery({
  queryKey: computed(() => ['sprints', props.org, boardId.value, 'open']),
  queryFn: () => get<{ sprints: Sprint[] }>(`${orgPath(props.org)}/boards/${boardId.value}/sprints?state=active,future`).then((r) => r.sprints),
  enabled: computed(() => board.value?.type === 'scrum'),
})
const takesSprint = computed(() => board.value?.type === 'scrum' && level.value === 0)
// Why the new item would not show on the chosen board, if it wouldn't.
const hidden = computed(() => {
  const b = board.value
  if (!b) return ''
  const c = b.criteria, f = form.value
  const misses = (want: string[] | undefined, have: string[]) => !!want?.length && !want.some((w) => have.some((h) => h.toLowerCase() === w.toLowerCase()))
  if (level.value > 0 && (b.type === 'kanban' || b.type === 'scrum')) return `${f.type} items don't appear as cards on this board.`
  if (misses(c.types, [f.type])) return `This board only shows: ${c.types!.join(', ')}.`
  if (misses(c.priorities, [f.priority])) return `This board only shows priority: ${c.priorities!.join(', ')}.`
  if (misses(c.labels, f.labels.split(/[\s,]+/))) return `This board only shows items labelled: ${c.labels!.join(', ')}.`
  const me = session.me?.user.id
  if (misses(c.assignees, [f.assignee ?? 'unassigned', f.assignee && f.assignee === me ? 'me' : ''])) return 'This board is filtered by assignee, and this one does not match.'
  if (c.status_categories?.length && !c.status_categories.includes('todo')) return 'This board does not show new (To Do) items.'
  if (c.text && !f.title.toLowerCase().includes(c.text.toLowerCase())) return `This board only shows summaries containing “${c.text}”.`
  return ''
})
const another = ref(false)
const created = ref<Issue | null>(null)

const create = useMutation({
  mutationFn: async () => {
    const f = form.value
    const issue = await post<Issue>(`${orgPath(props.org)}/spaces/${space.value}/issues`, {
      title: f.title.trim(), type: f.type, priority: f.priority || undefined,
      description: f.description.trim() || undefined, parent: f.parent || undefined,
      assignee_id: f.assignee ?? undefined, labels: f.labels.split(/[\s,]+/).filter(Boolean),
      start_date: f.start || undefined, due_date: f.due || undefined,
      fields: Object.keys(f.fields).length ? f.fields : undefined,
    })
    if (takesSprint.value && sprintId.value) await post(`${orgPath(props.org)}/sprints/${sprintId.value}/issues`, { issues: [issue.key] })
    return issue
  },
  onSuccess: (i) => {
    for (const k of ['cards', 'backlog', 'issues', 'issue']) qc.invalidateQueries({ queryKey: [k] })
    emit('created', i)
    if (another.value) { created.value = i; form.value = { ...blank(), type: form.value.type, parent: form.value.parent } }
    else emit('close')
  },
})
</script>

<template>
  <Modal title="Create" width="720px" @close="emit('close')">
    <form id="create-issue" class="space-y-5" @submit.prevent="create.mutate()">
      <p class="text-sm text-subtle">Required fields are marked with an asterisk <span class="text-danger">*</span></p>
      <p v-if="created" class="rounded-md bg-done-bg px-3 py-2 text-sm text-[var(--done-text)]">Created {{ created.key }}: {{ created.title }}</p>
      <div class="grid max-w-sm gap-5">
        <label class="block"><span class="field-label">Space <span class="text-danger">*</span></span>
          <div class="relative">
            <SpaceIcon v-if="spaceOptions.find((s) => s.key === space)" :space="spaceOptions.find((s) => s.key === space)!" :size="18" class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2" />
            <select v-model="space" class="input appearance-none pl-8" required>
              <option v-for="s in spaceOptions" :key="s.key" :value="s.key">{{ s.name }} ({{ s.key }})</option>
            </select>
            <ChevronDown :size="16" class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-subtle" />
          </div>
        </label>
        <label class="block"><span class="field-label">Work type <span class="text-danger">*</span></span>
          <div class="relative">
            <TypeIcon :type="form.type" class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2" />
            <select v-model="form.type" class="input appearance-none pl-8" required>
              <option v-for="t in config.data.value?.issue_types" :key="t.id" :value="t.name">{{ t.name }}</option>
            </select>
            <ChevronDown :size="16" class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-subtle" />
          </div>
        </label>
        <label class="block"><span class="field-label">Board</span>
          <select v-model="boardId" class="input" @change="sprintId = ''">
            <option value="">No specific board</option>
            <option v-for="b in boardOptions" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
          <span v-if="hidden" class="mt-1 block text-xs text-[var(--warning)]">{{ hidden }}</span>
        </label>
        <label v-if="takesSprint" class="block"><span class="field-label">Sprint</span>
          <select v-model="sprintId" class="input">
            <option value="">Backlog (no sprint)</option>
            <option v-for="s in sprints.data.value" :key="s.id" :value="s.id">{{ s.name }}{{ s.state === 'active' ? ' (active)' : '' }}</option>
          </select>
        </label>
      </div>
      <div class="border-t border-border" />
      <label class="block"><span class="field-label">Summary <span class="text-danger">*</span></span><input v-model="form.title" class="input" required maxlength="255" autofocus /></label>
      <div><span class="field-label">Description</span><RichText v-model="form.description" variant="field" placeholder="Add a description… Type **bold**, # heading, - list or [ ] task" /></div>
      <div class="grid max-w-sm gap-5">
        <div class="flex flex-wrap items-center gap-x-3"><span class="field-label w-full">Assignee</span>
          <UserPicker :org="org" :current="assignee" @pick="(id) => (form.assignee = id)">
            <button type="button" class="input flex items-center gap-2 text-left"><Avatar :person="assignee" :size="20" /><span class="flex-1 truncate">{{ assignee?.display_name ?? 'Automatic' }}</span><ChevronDown :size="16" class="text-subtle" /></button>
          </UserPicker>
          <button v-if="form.assignee !== session.me?.user.id" type="button" class="link text-sm" @click="form.assignee = session.me?.user.id ?? null">Assign to me</button>
        </div>
        <label v-if="level < 0 || (shown('parent') && (level === 0 || parentOptions.length))" class="block"><span class="field-label">Parent{{ level < 0 ? ' *' : '' }}</span>
          <select v-model="form.parent" class="input" :required="level < 0">
            <option value="">None</option>
            <option v-for="p in parentOptions" :key="p.key" :value="p.key">{{ p.key }} {{ p.title }}</option>
          </select>
        </label>
        <label v-if="shown('priority')" class="block"><span class="field-label">Priority</span>
          <div class="relative">
            <PriorityIcon :priority="form.priority" class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2" />
            <select v-model="form.priority" class="input appearance-none pl-8">
              <option v-for="p in config.data.value?.priorities" :key="p.id" :value="p.name">{{ p.name }}</option>
            </select>
            <ChevronDown :size="16" class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-subtle" />
          </div>
        </label>
        <label v-if="shown('labels')" class="block"><span class="field-label">Labels</span><input v-model="form.labels" class="input" placeholder="Separate with spaces or commas" /></label>
        <div v-if="shown('start_date') || shown('due_date')" class="grid grid-cols-2 gap-3">
          <label v-if="shown('start_date')" class="block"><span class="field-label">Start date</span><input v-model="form.start" type="date" class="input" /></label>
          <label v-if="shown('due_date')" class="block"><span class="field-label">Due date</span><input v-model="form.due" type="date" class="input" /></label>
        </div>
        <div v-for="cf in customFields" :key="cf.id"><span class="field-label" :title="cf.description ?? undefined">{{ cf.name }}</span>
          <FieldEditor :field="cf" :value="form.fields[cf.id]" :org="org" variant="form" @save="(v) => (form.fields = { ...form.fields, [cf.id]: v })" />
        </div>
      </div>
      <p v-if="create.error.value" class="text-sm text-danger">{{ create.error.value.message }}</p>
    </form>
    <template #footer="{ close }">
      <label class="mr-auto flex items-center gap-2 text-sm text-text"><input v-model="another" type="checkbox" class="size-4 accent-[var(--brand)]" /> Create another</label>
      <button class="btn btn-subtle" @click="close">Cancel</button>
      <button class="btn btn-primary" form="create-issue" :disabled="create.isPending.value">Create</button>
    </template>
  </Modal>
</template>
