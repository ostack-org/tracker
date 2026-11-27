<script setup lang="ts">
// The work item view: a large dialog with the content on the left and the
// status and details on the right.
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Check, ChevronDown, ChevronRight, CornerDownLeft, Ellipsis, Eye, Link2, Plus, Share2, ThumbsUp, Trash2, X } from 'lucide-vue-next'
import { ApiError, del, get, patch, post, put } from '@/api/client'
import { org as orgPath, useHistory, useIssue, useIssueConfig, useLayout, useProjects, useSearch } from '@/api/queries'
import { atLeast, type Issue, type LinkType } from '@/api/types'
import { ago, dateTime, shortDate } from '@/lib/format'
import { useSession } from '@/stores/session'
import Avatar from './Avatar.vue'
import FieldEditor from './FieldEditor.vue'
import ParentChip from './ParentChip.vue'
import Popover from './Popover.vue'
import PriorityIcon from './PriorityIcon.vue'
import StatusPill from './StatusPill.vue'
import StatusSelect from './StatusSelect.vue'
import TypeIcon from './TypeIcon.vue'
import UserPicker from './UserPicker.vue'
import PlanIcon from './plan/PlanIcon.vue'
const RichText = defineAsyncComponent(() => import('./RichText.vue'))

const props = defineProps<{ org: string; issueKey: string }>()
const emit = defineEmits<{ close: [] }>()
const qc = useQueryClient()
const route = useRoute(), router = useRouter()
const session = useSession()
const { issue, comments, links } = useIssue(() => props.org, () => props.issueKey)
const history = useHistory(() => props.org, () => props.issueKey)
const i = computed(() => issue.data.value)
const config = useIssueConfig(() => props.org, () => i.value?.space ?? '')
// The details follow the space's layout: its order, minus hidden fields.
const layout = useLayout(() => props.org, () => i.value?.space ?? '')
const details = computed(() => {
  const l = layout.data.value
  if (!l) return ['parent', 'labels', 'priority', 'start_date', 'due_date', 'reporter'].map((key) => ({ key, field: undefined }))
  return l.items.filter((it) => !it.hidden).map((it) => ({ key: it.key, field: l.fields.find((f) => f.id === it.key) }))
})
const linkTypes = useQuery({
  queryKey: computed(() => ['link-types', props.org]),
  queryFn: () => get<{ link_types: LinkType[] }>(`${orgPath(props.org)}/link-types`).then((r) => r.link_types),
  staleTime: 300_000,
})
const base = computed(() => `${orgPath(props.org)}/issues/${props.issueKey}`)
const projects = useProjects(() => props.org)
const milestones = computed(() => projects.data.value?.find((p) => p.id === i.value?.project?.id)?.milestones ?? [])
const canEdit = computed(() => atLeast(i.value?.permission, 'edit'))
const me = computed(() => (session.me ? { id: session.me.user.id, display_name: session.me.user.display_name } : null))
const error = ref('')
const fail = (e: unknown) => { error.value = e instanceof ApiError ? e.message : String(e); refresh() }

function refresh() {
  for (const k of ['issue', 'transitions', 'comments', 'links', 'history']) qc.invalidateQueries({ queryKey: [k, props.org, props.issueKey] })
  for (const k of ['cards', 'backlog', 'issues', 'projects', 'project', 'project-items']) qc.invalidateQueries({ queryKey: [k] })
}
function run<T, V = void>(fn: (v: V) => Promise<T>) {
  return useMutation({ mutationFn: fn, onSuccess: () => { error.value = ''; refresh() }, onError: fail })
}
// Field edits send the version read, so a concurrent change is refused.
// The newest version we know of: the loaded item, or a save that hasn't refetched yet.
let savedVersion = 0
const version = () => Math.max(i.value?.version ?? 0, savedVersion)
const update = run((body: Record<string, unknown>) => patch(base.value, { version: version(), ...body }))

const title = ref(''), description = ref(''), editingDesc = ref(false), editingTitle = ref(false)
watch(i, (v) => { if (v) { if (!editingTitle.value) title.value = v.title; if (!editingDesc.value && descState.value !== 'saving' && descState.value !== 'error') { description.value = v.description ?? ''; descSent = null } } }, { immediate: true })
function saveTitle() {
  editingTitle.value = false
  const t = title.value.trim()
  if (t && t !== i.value?.title) update.mutate({ title: t })
  else title.value = i.value?.title ?? ''
}
// The description saves itself: shortly after typing stops, and when you leave it.
// Saves run one after another, each with the version the previous one returned.
const descState = ref<'' | 'saving' | 'saved' | 'error'>('')
let descTimer: ReturnType<typeof setTimeout> | undefined, descQueue = Promise.resolve(), descSent: string | null = null
watch(description, () => { clearTimeout(descTimer); if (editingDesc.value) descTimer = setTimeout(saveDescription, 800) })
function saveDescription() {
  clearTimeout(descTimer)
  const v = description.value
  if (v === (descSent ?? i.value?.description ?? '')) return
  descSent = v; descState.value = 'saving'
  descQueue = descQueue.then(async () => {
    try {
      const r = await patch<Issue>(base.value, { version: version(), description: v || null })
      savedVersion = r.version; error.value = ''
      if (descSent === v) { descState.value = 'saved'; refresh() }
    } catch (e) { descSent = null; descState.value = 'error'; fail(e) }
  })
}
function leaveDescription() { editingDesc.value = false; saveDescription() }
onBeforeUnmount(saveDescription)

// Sections fold like the real thing.
const open = ref<Record<string, boolean>>({ description: true, children: true, links: true, details: true })
const toggle = (k: string) => (open.value[k] = !open.value[k])

const children = computed(() => i.value?.children ?? [])
const childLevel = computed(() => (i.value ? i.value.type.hierarchy_level - 1 : 0))
const childLabel = computed(() => (childLevel.value < 0 ? 'Subtasks' : 'Child work items'))
const doneCount = computed(() => children.value.filter((c) => c.status_category === 'done').length)
const donePct = computed(() => (children.value.length ? Math.round((100 * doneCount.value) / children.value.length) : 0))
// Children are added inline: type a summary, Enter creates it and keeps the
// field open for the next one; Esc or leaving it empty closes it.
const canHaveChildren = computed(() => !!i.value && i.value.type.hierarchy_level >= 0)
const childNoun = computed(() => (childLevel.value < 0 ? 'subtask' : 'child work item'))
const childType = computed(() => (childLevel.value < 0 ? config.data.value?.issue_types.find((t) => t.hierarchy_level < 0)?.name ?? 'Sub-task' : 'Task'))
const addingChild = ref(false), childTitle = ref(''), childInput = ref<HTMLInputElement>()
async function startChild() {
  open.value.children = true; addingChild.value = true
  await nextTick(); childInput.value?.focus()
}
const addChild = useMutation({
  mutationFn: (title: string) => post<Issue>(`${orgPath(props.org)}/spaces/${i.value!.space}/issues`, { title, type: childType.value, parent: i.value!.key }),
  onSuccess: () => { error.value = ''; refresh() },
  onError: (e, title) => { if (!childTitle.value) childTitle.value = title; fail(e) },
})
function submitChild() {
  const t = childTitle.value.trim()
  if (!t || addChild.isPending.value) return
  childTitle.value = ''; addChild.mutate(t)
}
watch(() => props.issueKey, () => { addingChild.value = false; childTitle.value = '' })
function leaveChild() { if (!childTitle.value.trim()) addingChild.value = false }

// Links.
const addingLink = ref(false), linkType = ref('blocks'), linkKey = ref('')
const linkPhrases = computed(() => (linkTypes.data.value ?? []).flatMap((t) => (t.outward === t.inward ? [t.outward] : [t.outward, t.inward])))
const linkCandidates = useSearch(() => props.org, () => ({ text: linkKey.value.trim() || undefined, spaces: linkKey.value.trim() ? undefined : [i.value?.space ?? ''] }), 20)
const addLink = run(() => post(`${base.value}/links`, { type: linkType.value, issue: linkKey.value.trim().toUpperCase() }).then(() => { linkKey.value = ''; addingLink.value = false }))
const unlink = run((id: string) => del(`${base.value}/links/${id}`))
const linkGroups = computed(() => {
  const m = new Map<string, NonNullable<typeof links.data.value>['links']>()
  for (const l of links.data.value?.links ?? []) m.set(l.phrase, [...(m.get(l.phrase) ?? []), l])
  return [...m]
})
const linkCount = computed(() => (links.data.value?.links.length ?? 0) + (links.data.value?.remote_links.length ?? 0))

// Activity: comments, history, or both.
const tab = ref<'all' | 'comments' | 'history'>('comments')
const commentBody = ref(''), commenting = ref(false)
const addComment = run(() => post(`${base.value}/comments`, { body: commentBody.value.trim() }).then(() => { commentBody.value = ''; commenting.value = false }))
const deleteComment = run((id: string) => del(`${base.value}/comments/${id}`))
type Item = { kind: 'comment'; at: string; c: NonNullable<typeof comments.data.value>[number] } | { kind: 'history'; at: string; h: NonNullable<typeof history.data.value>[number] }
const activity = computed<Item[]>(() => {
  const cs: Item[] = tab.value === 'history' ? [] : (comments.data.value ?? []).map((c) => ({ kind: 'comment', at: c.created_at, c }))
  const hs: Item[] = tab.value === 'comments' ? [] : (history.data.value ?? []).map((h) => ({ kind: 'history', at: h.at, h }))
  return [...cs, ...hs].sort((a, b) => (a.at < b.at ? 1 : -1))
})
const fieldName = (f: string) => ({ assignee_id: 'Assignee', reporter_id: 'Reporter', status_id: 'Status', priority_id: 'Priority', type_id: 'Work type', parent_id: 'Parent' } as Record<string, string>)[f] ?? f.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

const vote = run(() => (i.value?.voted ? del(`${base.value}/vote`) : put(`${base.value}/vote`)))
const watchIt = run(() => (i.value?.watching ? del(`${base.value}/watchers`) : put(`${base.value}/watchers`)))
const remove = run(() => del(base.value).then(close))
function confirmDelete() { if (confirm(`Delete ${props.issueKey}? This cannot be undone.`)) remove.mutate() }
const copied = ref(false)
async function share() {
  try { await navigator.clipboard.writeText(location.href); copied.value = true; setTimeout(() => (copied.value = false), 1500) } catch { /* no clipboard */ }
}

// Labels and dates.
const newLabel = ref('')
function addLabel() {
  const l = newLabel.value.trim().replace(/\s+/g, '-')
  newLabel.value = ''
  if (l && i.value && !i.value.labels.includes(l)) update.mutate({ labels: [...i.value.labels, l] })
}
const parentOptions = useSearch(() => props.org, () => ({ spaces: [i.value?.space ?? ''] }), 300)
const parents = computed(() => (parentOptions.data.value ?? []).filter((c) => i.value && c.hierarchy_level === i.value.type.hierarchy_level + 1))

const go = (key: string) => router.replace({ query: { ...route.query, issue: key } })
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.defaultPrevented && !(e.target as HTMLElement).closest('input,textarea,select,[contenteditable="true"]')) close()
}
onMounted(() => document.addEventListener('keydown', onKey))
// Shown after mount so the enter transition runs; closing animates out first.
const shown = ref(false)
onMounted(() => (shown.value = true))
const close = () => (shown.value = false)
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="modal" :duration="{ enter: 320, leave: 180 }" @after-leave="emit('close')">
    <div v-if="shown" class="modal-blanket fixed inset-0 z-40 flex items-start justify-center overflow-y-auto p-4 pt-[4vh] max-sm:p-0" @mousedown.self="close">
      <div class="modal-dialog flex h-[92vh] w-full max-w-[1200px] relative flex-col overflow-hidden rounded-xl bg-panel shadow-overlay max-sm:h-full" role="dialog" :aria-label="i ? `${i.key} ${i.title}` : issueKey">
        <!-- The side column's darker strip runs the full height, behind the header too. -->
        <div v-if="i" class="pointer-events-none absolute inset-y-0 right-0 w-[380px] border-l border-border bg-overlay max-md:hidden" />
        <!-- Header: breadcrumb and actions. -->
        <header class="relative flex h-14 shrink-0 items-center gap-2 px-6 max-sm:px-4">
          <nav class="flex min-w-0 items-center gap-1.5 text-sm text-subtle" aria-label="Breadcrumb">
            <template v-if="i?.parent">
              <TypeIcon :type="i.parent.type ?? 'Epic'" />
              <button class="key truncate text-xs hover:underline" @click="go(i.parent.key)">{{ i.parent.key }}</button>
              <span>/</span>
            </template>
            <TypeIcon v-if="i" :type="i.type.name" />
            <span class="key text-xs text-subtle">{{ issueKey }}</span>
          </nav>
          <div v-if="i" class="ml-auto flex items-center gap-1">
            <button class="btn btn-subtle px-2" :class="i.watching && 'btn-selected'" :title="i.watching ? 'Stop watching' : 'Start watching'" @click="watchIt.mutate()">
              <Eye :size="16" /> {{ i.watchers }}
            </button>
            <button class="btn btn-subtle px-2" :class="i.voted && 'btn-selected'" :title="i.voted ? 'Remove vote' : 'Vote for this'" @click="vote.mutate()">
              <ThumbsUp :size="16" /> {{ i.votes }}
            </button>
            <button class="btn btn-subtle btn-icon" :title="copied ? 'Link copied' : 'Copy link'" aria-label="Copy link" @click="share"><Share2 :size="16" /></button>
            <Popover align="end" :width="200">
              <template #trigger><button class="btn btn-subtle btn-icon" aria-label="More actions"><Ellipsis :size="16" /></button></template>
              <template #default="{ close }">
                <button type="button" class="menu-item" @click="close(); share()"><Link2 :size="16" /> Copy link</button>
                <button v-if="canEdit" type="button" class="menu-item text-danger" @click="close(); confirmDelete()"><Trash2 :size="16" /> Delete</button>
              </template>
            </Popover>
            <button class="btn btn-subtle btn-icon" aria-label="Close" @click="close"><X :size="18" /></button>
          </div>
          <button v-else class="btn btn-subtle btn-icon ml-auto" aria-label="Close" @click="close"><X :size="18" /></button>
        </header>

        <div v-if="issue.isPending.value" class="p-6 text-subtlest">Loading…</div>
        <div v-else-if="issue.isError.value" class="p-6 text-danger">{{ issue.error.value?.message }}</div>
        <div v-else-if="i" class="relative flex min-h-0 flex-1 max-md:flex-col max-md:overflow-y-auto">
          <!-- Main column. -->
          <section class="min-w-0 flex-1 overflow-y-auto px-6 pb-10 max-md:overflow-visible max-sm:px-4">
            <p v-if="error" class="mb-3 flex items-center gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">{{ error }} <button class="link ml-auto" @click="error = ''">Dismiss</button></p>
            <textarea v-model="title" rows="1" :readonly="!canEdit" aria-label="Summary"
              class="-mx-2 mb-3 w-[calc(100%+16px)] resize-none rounded-md border-2 border-transparent bg-transparent px-2 py-1 text-2xl font-medium leading-8 text-text outline-none field-sizing-content hover:bg-hover focus:border-focus focus:bg-input"
              @focus="editingTitle = true" @blur="saveTitle" @keydown.enter.prevent="($event.target as HTMLElement).blur()" @keydown.esc.prevent="title = i.title; ($event.target as HTMLElement).blur()" />

            <div v-if="canEdit" class="mb-5 flex gap-2">
              <button v-if="childLevel >= -1 && i.type.hierarchy_level >= 0" class="btn btn-icon border border-border bg-transparent" :aria-label="childLevel < 0 ? 'Add subtask' : 'Add child'" :title="childLevel < 0 ? 'Add subtask' : 'Add child'" @click="startChild"><Plus :size="16" /></button>
              <button class="btn btn-icon border border-border bg-transparent" aria-label="Link work item" title="Link work item" @click="open.links = true; addingLink = true"><Link2 :size="16" /></button>
            </div>

            <!-- Description -->
            <div class="mb-6">
              <button class="mb-1 flex items-center gap-1 rounded-md font-semibold text-text hover:bg-hover" @click="toggle('description')">
                <component :is="open.description ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /> Description
              </button>
              <template v-if="open.description">
                <RichText v-model="description" :editable="canEdit" :placeholder="canEdit ? 'Add a description… Type **bold**, # heading, - list or [ ] task' : 'None'"
                  @focus="editingDesc = true" @blur="leaveDescription" />
                <p v-if="canEdit" class="mt-1 flex h-4 items-center gap-1 text-xs" :class="descState === 'error' ? 'text-danger' : 'text-subtlest'" aria-live="polite">
                  <template v-if="descState === 'saving'">Saving…</template>
                  <template v-else-if="descState === 'saved'"><Check :size="12" :stroke-width="2.5" /> Saved</template>
                  <template v-else-if="descState === 'error'">Couldn’t save. Your text is still here; edit to retry.</template>
                </p>
              </template>
            </div>

            <!-- Subtasks / child work items -->
            <div v-if="children.length || (canEdit && canHaveChildren)" class="mb-6">
              <div class="mb-2 flex items-center gap-1">
                <button class="flex items-center gap-1 rounded-md font-semibold text-text hover:bg-hover" @click="toggle('children')">
                  <component :is="open.children ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /> {{ childLabel }}
                </button>
                <button v-if="canEdit && canHaveChildren" class="btn btn-subtle btn-icon btn-sm ml-auto w-6" :aria-label="`Add ${childNoun}`" :title="`Add ${childNoun}`" @click="startChild"><Plus :size="16" /></button>
              </div>
              <template v-if="open.children">
                <div v-if="children.length" class="mb-2 flex items-center gap-3">
                  <div class="flex h-1.5 flex-1 overflow-hidden rounded-full" style="background: var(--bar-todo)">
                    <div class="h-full rounded-full" style="background: var(--bar-done)" :style="{ width: `${donePct}%` }" />
                  </div>
                  <span class="shrink-0 text-sm text-subtle">{{ donePct }}% Done</span>
                </div>
                <div class="overflow-x-auto rounded-md border border-border">
                  <table v-if="children.length" class="w-full min-w-[560px] border-collapse text-sm">
                    <thead><tr>
                      <th class="table-head pl-3">Work</th><th class="table-head w-24">Priority</th>
                      <th class="table-head w-40">Assignee</th><th class="table-head w-36">Status</th>
                    </tr></thead>
                    <tbody>
                      <tr v-for="c in children" :key="c.key" class="h-10 cursor-pointer border-b border-border last:border-0 hover:bg-hover" @click="go(c.key)">
                        <td class="pl-3 pr-2"><div class="flex min-w-0 items-center gap-2">
                          <TypeIcon :type="c.type ?? 'Task'" /><span class="key shrink-0 text-subtlest" :class="c.status_category === 'done' && 'line-through'">{{ c.key }}</span><span class="truncate text-text">{{ c.title }}</span>
                        </div></td>
                        <td class="px-2"><PriorityIcon :priority="c.priority" /></td>
                        <td class="px-2"><div class="flex min-w-0 items-center gap-2"><Avatar :person="c.assignee ?? null" :size="24" /><span class="truncate" :class="!c.assignee && 'text-subtlest'">{{ c.assignee?.display_name ?? 'Unassigned' }}</span></div></td>
                        <td class="px-2" @click.stop>
                          <StatusSelect :org="org" :issue-key="c.key" :name="c.status ?? ''" :category="c.status_category" :disabled="!canEdit" @error="(m) => (error = m)" @changed="refresh" />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <template v-if="canEdit && canHaveChildren">
                    <form v-if="addingChild" class="flex h-10 items-center gap-2 bg-input pl-3 pr-2 shadow-[inset_0_0_0_1px_var(--focus)]" :class="{ 'border-t border-border': children.length }" @submit.prevent="submitChild">
                      <TypeIcon :type="childType" />
                      <input ref="childInput" v-model="childTitle" maxlength="255" :placeholder="`What needs to be done?`" :aria-label="`New ${childNoun} summary`"
                        class="h-full min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-subtlest" style="outline: none" @keydown.esc.stop.prevent="childTitle = ''; addingChild = false" @blur="leaveChild" />
                      <button type="submit" class="grid size-6 place-items-center rounded-md border border-border text-subtle transition-colors enabled:hover:bg-hover enabled:hover:text-text disabled:opacity-60" :class="childTitle.trim() && 'border-focus text-text'" :disabled="!childTitle.trim() || addChild.isPending.value" aria-label="Create" title="Create (Enter)" @mousedown.prevent><CornerDownLeft :size="14" /></button>
                    </form>
                    <button v-else type="button" class="flex h-10 w-full items-center gap-2 pl-3 text-left text-sm text-subtle hover:bg-hover hover:text-text" :class="{ 'border-t border-border': children.length }" @click="startChild">
                      <Plus :size="16" /> Add {{ childNoun }}
                    </button>
                  </template>
                </div>
              </template>
            </div>

            <!-- Linked work items -->
            <div v-if="linkCount || addingLink" class="mb-6">
              <div class="mb-2 flex items-center gap-1">
                <button class="flex items-center gap-1 rounded-md font-semibold text-text hover:bg-hover" @click="toggle('links')">
                  <component :is="open.links ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /> Linked work items
                </button>
                <button v-if="canEdit" class="btn btn-subtle btn-icon btn-sm ml-auto w-6" aria-label="Link work item" @click="addingLink = true"><Plus :size="16" /></button>
              </div>
              <template v-if="open.links">
                <form v-if="addingLink" class="mb-3 flex flex-wrap gap-2" @submit.prevent="addLink.mutate()">
                  <select v-model="linkType" class="input w-44"><option v-for="p in linkPhrases" :key="p" :value="p">{{ p }}</option></select>
                  <input v-model="linkKey" class="input min-w-48 flex-1" list="link-candidates" placeholder="Search or type a key, e.g. PAY-12" required autofocus />
                  <datalist id="link-candidates"><option v-for="c in linkCandidates.data.value?.filter((c) => c.key !== i!.key)" :key="c.key" :value="c.key">{{ c.title }}</option></datalist>
                  <button class="btn btn-primary" :disabled="addLink.isPending.value">Link</button>
                  <button type="button" class="btn btn-subtle" @click="addingLink = false">Cancel</button>
                </form>
                <div v-for="[phrase, ls] in linkGroups" :key="phrase" class="mb-2">
                  <div class="mb-1 text-xs font-semibold text-subtle">{{ phrase }}</div>
                  <div class="overflow-hidden rounded-md border border-border">
                    <div v-for="l in ls" :key="l.id" class="group flex h-10 cursor-pointer items-center gap-2 border-b border-border px-3 text-sm last:border-0 hover:bg-hover" @click="go(l.key)">
                      <span class="key shrink-0 text-subtlest" :class="l.status_category === 'done' && 'line-through'">{{ l.key }}</span>
                      <span class="flex-1 truncate text-text">{{ l.title }}</span>
                      <StatusPill :name="l.status" :category="l.status_category" />
                      <button v-if="canEdit" class="btn btn-subtle btn-icon btn-sm invisible w-6 group-hover:visible" title="Remove link" @click.stop="unlink.mutate(l.id)"><X :size="14" /></button>
                    </div>
                  </div>
                </div>
                <div v-if="links.data.value?.remote_links.length" class="mb-2">
                  <div class="mb-1 text-xs font-semibold text-subtle">Web links</div>
                  <a v-for="r in links.data.value.remote_links" :key="r.id" :href="r.url" target="_blank" rel="noopener noreferrer" class="link flex items-center gap-2 py-1 text-sm"><Link2 :size="14" /> {{ r.title }}</a>
                </div>
              </template>
            </div>

            <!-- Activity -->
            <div>
              <h3 class="mb-2 font-semibold text-text">Activity</h3>
              <div class="mb-4 flex gap-1" role="tablist">
                <button v-for="t in (['all', 'comments', 'history'] as const)" :key="t" role="tab" :aria-selected="tab === t" class="btn btn-sm h-7 px-2.5" :class="tab === t ? 'btn-selected' : 'btn-subtle'" @click="tab = t">
                  {{ t === 'all' ? 'All' : t === 'comments' ? 'Comments' : 'History' }}
                </button>
              </div>
              <form v-if="tab !== 'history'" class="mb-6 flex gap-3" @submit.prevent="commentBody.trim() && addComment.mutate()">
                <Avatar :person="me" :size="32" />
                <div class="min-w-0 flex-1">
                  <textarea v-if="commenting" v-model="commentBody" class="input min-h-24 field-sizing-content" placeholder="Add a comment…" autofocus
                    @keydown.meta.enter="commentBody.trim() && addComment.mutate()" @keydown.ctrl.enter="commentBody.trim() && addComment.mutate()" @keydown.esc.prevent="commenting = false" />
                  <button v-else type="button" class="input text-left text-subtlest" @click="commenting = true">Add a comment…</button>
                  <div v-if="commenting" class="mt-2 flex gap-2">
                    <button class="btn btn-primary" :disabled="!commentBody.trim() || addComment.isPending.value">Save</button>
                    <button type="button" class="btn btn-subtle" @click="commenting = false; commentBody = ''">Cancel</button>
                  </div>
                  <p v-else class="mt-1.5 text-xs text-subtlest"><b>Pro tip:</b> press Ctrl+Enter to save</p>
                </div>
              </form>
              <div v-for="a in activity" :key="a.kind + a.at + (a.kind === 'comment' ? a.c.id : '')" class="group mb-5 flex gap-3">
                <Avatar :person="a.kind === 'comment' ? a.c.author : a.h.actor" :size="32" />
                <div class="min-w-0 flex-1">
                  <div class="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm">
                    <span class="font-semibold text-text">{{ (a.kind === 'comment' ? a.c.author : a.h.actor)?.display_name ?? 'Automation' }}</span>
                    <span v-if="a.kind === 'history'" class="text-subtle">
                      <template v-if="a.h.changes.length === 1">changed the <b class="font-semibold">{{ fieldName(a.h.changes[0]!.field) }}</b></template>
                      <template v-else>made {{ a.h.changes.length }} changes</template>
                    </span>
                    <span class="text-xs text-subtle" :title="dateTime(a.at)">{{ ago(a.at) }}</span>
                    <span v-if="a.kind === 'comment' && a.c.visibility" class="lozenge" style="background: var(--prog-bg); color: var(--prog-text)">{{ a.c.visibility.value }}</span>
                  </div>
                  <template v-if="a.kind === 'comment'">
                    <div class="whitespace-pre-wrap break-words text-text">{{ a.c.body }}</div>
                    <button v-if="a.c.author?.id === session.me?.user.id" class="mt-1 text-xs font-medium text-subtle hover:underline" @click="deleteComment.mutate(a.c.id)">Delete</button>
                  </template>
                  <div v-else class="space-y-1 text-sm">
                    <div v-for="(ch, n) in a.h.changes" :key="n" class="flex flex-wrap items-center gap-2">
                      <span v-if="a.h.changes.length > 1" class="w-24 shrink-0 text-xs font-semibold text-subtle">{{ fieldName(ch.field) }}</span>
                      <span class="text-subtle" :class="ch.from && 'line-through'">{{ ch.from || 'None' }}</span>
                      <span class="text-subtlest">→</span>
                      <span class="text-text">{{ ch.to || 'None' }}</span>
                    </div>
                  </div>
                </div>
              </div>
              <p v-if="!activity.length" class="text-sm text-subtlest">No activity yet.</p>
            </div>
          </section>

          <!-- Side column. -->
          <aside class="w-[380px] shrink-0 overflow-y-auto px-6 pb-8 max-md:w-full max-md:border-t max-md:border-border max-md:bg-overlay max-md:pt-4 max-sm:px-4">
            <div class="mb-4 flex items-center gap-2">
              <StatusSelect :org="org" :issue-key="i.key" :name="i.status.name" :category="i.status.category" :version="i.version" :disabled="!canEdit" variant="button"
                @error="(m) => (error = m)" @changed="refresh" />
              <span v-if="i.resolution" class="text-sm text-subtle">{{ i.resolution.name }}</span>
            </div>

            <div>
              <button class="-ml-1 flex h-9 w-full items-center gap-1.5 rounded-md px-1 text-xs font-medium text-subtlest hover:text-subtle" @click="toggle('details')">
                <component :is="open.details ? ChevronDown : ChevronRight" :size="14" /> Details
              </button>
              <dl v-if="open.details" class="flex flex-col pb-4 text-sm">
                <dt class="pt-3 pb-1 text-xs font-medium text-subtlest">Assignee</dt>
                <dd class="flex flex-wrap items-center gap-x-3">
                  <UserPicker :org="org" :current="i.assignee" :disabled="!canEdit" @pick="(id) => update.mutate({ assignee_id: id })">
                    <button type="button" class="-ml-1 flex items-center gap-2 whitespace-nowrap rounded-md pl-1 pr-2 py-1 text-left hover:bg-hover"><Avatar :person="i.assignee" :size="24" /><span :class="!i.assignee && 'text-subtle'">{{ i.assignee?.display_name ?? 'Unassigned' }}</span></button>
                  </UserPicker>
                  <button v-if="canEdit && i.assignee?.id !== session.me?.user.id" class="link text-sm" @click="update.mutate({ assignee_id: session.me?.user.id })">Assign to me</button>
                </dd>

                <dt class="pt-3 pb-1 text-xs font-medium text-subtlest">Work type</dt>
                <dd>
                  <Popover v-if="canEdit" :width="200">
                    <template #trigger><button type="button" class="-ml-1 flex w-full items-center gap-2 rounded-md pl-1 pr-2 py-1.5 text-left hover:bg-hover"><TypeIcon :type="i.type.name" />{{ i.type.name }}</button></template>
                    <template #default="{ close }">
                      <button v-for="t in config.data.value?.issue_types.filter((t) => t.hierarchy_level === i!.type.hierarchy_level)" :key="t.id" type="button" class="menu-item" :aria-selected="i.type.id === t.id" @click="close(); update.mutate({ type: t.name })">
                        <TypeIcon :type="t.name" /> {{ t.name }}
                      </button>
                    </template>
                  </Popover>
                  <div v-else class="flex items-center gap-2 py-1.5"><TypeIcon :type="i.type.name" />{{ i.type.name }}</div>
                </dd>

                <dt class="pt-3 pb-1 text-xs font-medium text-subtlest">Project</dt>
                <dd>
                  <Popover v-if="canEdit" :width="280">
                    <template #trigger><button type="button" class="-ml-1 flex w-full items-center gap-2 rounded-md pl-1 pr-2 py-1.5 text-left hover:bg-hover">
                      <template v-if="i.project"><PlanIcon :icon="i.project.icon" :color="i.project.color" :size="18" />{{ i.project.name }}</template><span v-else class="text-subtle">None</span>
                    </button></template>
                    <template #default="{ close }">
                      <button type="button" class="menu-item" :aria-selected="!i.project" @click="close(); update.mutate({ project: null })">None</button>
                      <button v-for="p in projects.data.value?.filter((p) => !['completed', 'canceled'].includes(p.status) || p.id === i!.project?.id)" :key="p.id" type="button" class="menu-item" :aria-selected="i.project?.id === p.id" @click="close(); update.mutate({ project: p.id })">
                        <PlanIcon :icon="p.icon" :color="p.color" :size="18" /><span class="flex-1 truncate">{{ p.name }}</span><Check v-if="i.project?.id === p.id" :size="16" />
                      </button>
                      <p v-if="!projects.data.value?.length" class="px-3 py-2 text-subtlest">No projects yet</p>
                    </template>
                  </Popover>
                  <div v-else class="flex items-center gap-2 py-1.5"><template v-if="i.project"><PlanIcon :icon="i.project.icon" :color="i.project.color" :size="18" /><RouterLink :to="`/${org}/projects/${i.project.id}`" class="link">{{ i.project.name }}</RouterLink></template><span v-else class="text-subtle">None</span></div>
                </dd>
                <template v-if="i.project">
                  <dt class="pt-3 pb-1 text-xs font-medium text-subtlest">Milestone</dt>
                  <dd>
                    <Popover v-if="canEdit" :width="240">
                      <template #trigger><button type="button" class="-ml-1 flex w-full items-center gap-2 rounded-md pl-1 pr-2 py-1.5 text-left hover:bg-hover">
                        <span v-if="i.milestone">{{ i.milestone.name }}</span><span v-else class="text-subtle">None</span>
                      </button></template>
                      <template #default="{ close }">
                        <button type="button" class="menu-item" :aria-selected="!i.milestone" @click="close(); update.mutate({ milestone: null })">None</button>
                        <button v-for="m in milestones" :key="m.id" type="button" class="menu-item" :aria-selected="i.milestone?.id === m.id" @click="close(); update.mutate({ milestone: m.id })">
                          <span class="flex-1 truncate">{{ m.name }}</span><span v-if="m.target_date" class="text-xs text-subtlest">{{ shortDate(m.target_date) }}</span>
                        </button>
                        <p v-if="!milestones.length" class="px-3 py-2 text-subtlest">This project has no milestones</p>
                      </template>
                    </Popover>
                    <div v-else class="py-1.5"><span v-if="i.milestone">{{ i.milestone.name }}</span><span v-else class="text-subtle">None</span></div>
                  </dd>
                </template>

                <template v-for="it in details" :key="it.key">
                  <template v-if="it.key === 'parent'">
                    <dt class="pt-3 pb-1 text-xs font-medium text-subtlest">Parent</dt>
                    <dd>
                      <Popover v-if="canEdit && i.type.hierarchy_level >= 0" :width="320">
                        <template #trigger><button type="button" class="-ml-1 flex w-full items-center rounded-md pl-1 pr-2 py-1.5 text-left hover:bg-hover">
                          <ParentChip v-if="i.parent" :parent="i.parent" /><span v-else class="text-subtle">None</span>
                        </button></template>
                        <template #default="{ close }">
                          <button type="button" class="menu-item" :aria-selected="!i.parent" @click="close(); update.mutate({ parent: null })">None</button>
                          <button v-for="p in parents" :key="p.key" type="button" class="menu-item" :aria-selected="i.parent?.key === p.key" @click="close(); update.mutate({ parent: p.key })">
                            <TypeIcon :type="p.type" /><span class="key shrink-0 text-subtlest">{{ p.key }}</span><span class="truncate">{{ p.title }}</span>
                          </button>
                          <p v-if="!parents.length" class="px-3 py-2 text-subtlest">No possible parents in this space</p>
                        </template>
                      </Popover>
                      <div v-else class="py-1.5"><button v-if="i.parent" class="link" @click="go(i.parent.key)">{{ i.parent.key }} {{ i.parent.title }}</button><span v-else class="text-subtle">None</span></div>
                    </dd>
                  </template>
                  <template v-else-if="it.key === 'labels'">
                    <dt class="pt-3 pb-1 text-xs font-medium text-subtlest">Labels</dt>
                    <dd class="py-1">
                      <div class="flex flex-wrap items-center gap-1">
                        <span v-for="l in i.labels" :key="l" class="group inline-flex h-5 items-center gap-0.5 rounded-md bg-neutral px-1.5 text-xs text-text">
                          {{ l }}<button v-if="canEdit" class="hidden text-subtle group-hover:inline" :aria-label="`Remove ${l}`" @click="update.mutate({ labels: i.labels.filter((x) => x !== l) })"><X :size="12" /></button>
                        </span>
                        <input v-if="canEdit" v-model="newLabel" class="h-6 min-w-16 flex-1 rounded-md bg-transparent px-1 text-sm outline-none placeholder:text-subtle hover:bg-hover focus:bg-input focus:ring-1 focus:ring-focus"
                          :placeholder="i.labels.length ? 'Add' : 'None'" @keydown.enter.prevent="addLabel" @blur="addLabel" />
                        <span v-else-if="!i.labels.length" class="text-subtle">None</span>
                      </div>
                    </dd>
                  </template>
                  <template v-else-if="it.key === 'priority'">
                    <dt class="pt-3 pb-1 text-xs font-medium text-subtlest">Priority</dt>
                    <dd>
                      <Popover v-if="canEdit" :width="200">
                        <template #trigger><button type="button" class="-ml-1 flex w-full items-center gap-2 rounded-md pl-1 pr-2 py-1.5 text-left hover:bg-hover"><PriorityIcon :priority="i.priority?.name" />{{ i.priority?.name ?? 'None' }}</button></template>
                        <template #default="{ close }">
                          <button v-for="p in config.data.value?.priorities" :key="p.id" type="button" class="menu-item" :aria-selected="i.priority?.id === p.id" @click="close(); update.mutate({ priority: p.name })">
                            <PriorityIcon :priority="p.name" /> {{ p.name }}
                          </button>
                        </template>
                      </Popover>
                      <div v-else class="flex items-center gap-2 py-1.5"><PriorityIcon :priority="i.priority?.name" />{{ i.priority?.name ?? 'None' }}</div>
                    </dd>
                  </template>
                  <template v-else-if="it.key === 'start_date'">
                    <dt class="pt-3 pb-1 text-xs font-medium text-subtlest">Start date</dt>
                    <dd><input type="date" class="-ml-1 h-8 w-full rounded-md bg-transparent px-1 text-sm text-text outline-none hover:bg-hover focus:bg-input focus:ring-1 focus:ring-focus" :value="i.start_date ?? ''" :readonly="!canEdit"
                      @change="update.mutate({ start_date: ($event.target as HTMLInputElement).value || null })" /></dd>
                  </template>
                  <template v-else-if="it.key === 'due_date'">
                    <dt class="pt-3 pb-1 text-xs font-medium text-subtlest">Due date</dt>
                    <dd><input type="date" class="-ml-1 h-8 w-full rounded-md bg-transparent px-1 text-sm text-text outline-none hover:bg-hover focus:bg-input focus:ring-1 focus:ring-focus" :value="i.due_date ?? ''" :readonly="!canEdit"
                      @change="update.mutate({ due_date: ($event.target as HTMLInputElement).value || null })" /></dd>
                  </template>
                  <template v-else-if="it.key === 'reporter'">
                    <dt class="pt-3 pb-1 text-xs font-medium text-subtlest">Reporter</dt>
                    <dd>
                      <UserPicker :org="org" :current="i.reporter" :disabled="!canEdit" :allow-none="false" @pick="(id) => id && update.mutate({ reporter_id: id })">
                        <button type="button" class="-ml-1 flex items-center gap-2 whitespace-nowrap rounded-md pl-1 pr-2 py-1 text-left hover:bg-hover"><Avatar :person="i.reporter" :size="24" />{{ i.reporter?.display_name ?? 'None' }}</button>
                      </UserPicker>
                    </dd>
                  </template>
                  <template v-else-if="it.field">
                    <dt class="pt-3 pb-1 text-xs font-medium text-subtlest" :title="it.field.description ?? undefined">{{ it.field.name }}</dt>
                    <dd><FieldEditor :field="it.field" :value="i.fields[it.field.id]" :org="org" :editable="canEdit" @save="(v) => update.mutate({ fields: { [it.field!.id]: v } })" /></dd>
                  </template>
                </template>
              </dl>
            </div>
            <div class="mt-2 space-y-0.5 border-t border-border pt-4 text-xs text-subtlest">
              <p :title="dateTime(i.created_at)">Created {{ shortDate(i.created_at) }}<template v-if="i.creator"> by {{ i.creator.display_name }}</template></p>
              <p :title="dateTime(i.updated_at)">Updated {{ ago(i.updated_at) }}</p>
              <p v-if="i.resolved_at" :title="dateTime(i.resolved_at)">Resolved {{ shortDate(i.resolved_at) }}</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
    </Transition>
  </Teleport>
</template>
