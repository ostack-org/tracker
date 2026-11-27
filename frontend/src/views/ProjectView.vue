<script setup lang="ts">
// One project, laid out like a work item: title and sections on the left,
// the status button and a Details panel on the right.
import { useQueryClient } from '@tanstack/vue-query'
import { Check, ChevronDown, ChevronRight, Diamond, Ellipsis, LayoutDashboard, Link2, ListChecks, MessageSquare, Pencil, Plus, Trash2, X } from 'lucide-vue-next'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError, del, patch, post } from '@/api/client'
import { org as orgPath, useInitiatives, useMembers, useProject } from '@/api/queries'
import type { Milestone } from '@/api/types'
import { useSession } from '@/stores/session'
import { ago, dateTime, shortDate } from '@/lib/format'
import { colors, icons, percent, priorities, priorityName } from '@/lib/plan'
import Avatar from '@/components/Avatar.vue'
import Popover from '@/components/Popover.vue'
import PriorityIcon from '@/components/PriorityIcon.vue'
import UserPicker from '@/components/UserPicker.vue'
import HealthBadge from '@/components/plan/HealthBadge.vue'
import PlanIcon from '@/components/plan/PlanIcon.vue'
import PlanStatus from '@/components/plan/PlanStatus.vue'
import ProgressBar from '@/components/plan/ProgressBar.vue'
import Timeline from '@/components/plan/Timeline.vue'
import UpdatesFeed from '@/components/plan/UpdatesFeed.vue'
const RichText = defineAsyncComponent(() => import('@/components/RichText.vue'))

const props = defineProps<{ org: string; id: string }>()
const route = useRoute(), router = useRouter()
const qc = useQueryClient()
const session = useSession()
const project = useProject(() => props.org, () => props.id)
const members = useMembers(() => props.org)
const initiatives = useInitiatives(() => props.org)
const p = computed(() => project.data.value)
const role = computed(() => session.orgs.find((o) => o.subdomain === props.org)?.role)
const canWrite = computed(() => role.value !== 'guest' && role.value !== 'placeholder')

type Tab = 'overview' | 'items' | 'updates'
const tab = computed<Tab>(() => (['items', 'updates'].includes(route.query.tab as string) ? route.query.tab as Tab : 'overview'))
const setTab = (t: Tab) => router.replace({ query: { ...route.query, tab: t === 'overview' ? undefined : t } })
const open = ref({ description: true, milestones: true, update: true, details: true, progress: true })
const toggle = (k: keyof typeof open.value) => (open.value[k] = !open.value[k])

const error = ref('')
const base = computed(() => `${orgPath(props.org)}/projects/${p.value?.id ?? props.id}`)
async function refresh() {
  await Promise.all([qc.invalidateQueries({ queryKey: ['project', props.org] }), qc.invalidateQueries({ queryKey: ['projects', props.org] }),
    qc.invalidateQueries({ queryKey: ['initiative', props.org] }), qc.invalidateQueries({ queryKey: ['initiatives', props.org] })])
}
async function save(body: Record<string, unknown>) {
  error.value = ''
  try { await patch(base.value, body); await refresh() } catch (e) { error.value = e instanceof ApiError ? e.message : 'Could not save.' }
}

const name = ref(''), summary = ref(''), description = ref('')
watch(p, (v) => { if (v) { name.value = v.name; summary.value = v.summary ?? ''; description.value = v.description ?? '' } }, { immediate: true })
const saveName = () => { const t = name.value.trim(); if (!t) name.value = p.value!.name; else if (t !== p.value!.name) save({ name: t }) }
const saveSummary = () => { if (summary.value.trim() !== (p.value!.summary ?? '')) save({ summary: summary.value.trim() || null }) }
const saveDescription = () => { if (description.value !== (p.value!.description ?? '')) save({ description: description.value || null }) }

const toggleMember = (id: string) => {
  const cur = p.value!.members?.map((m) => m.id) ?? []
  save({ member_ids: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] })
}
const toggleInitiative = (id: string) => {
  const cur = p.value!.initiatives.map((n) => n.id)
  save({ initiatives: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] })
}

// Milestones.
const editing = ref<string | null>(null) // milestone id, or 'new'
const ms = ref({ name: '', target_date: '' })
function editMilestone(m?: Milestone) {
  open.value.milestones = true
  editing.value = m?.id ?? 'new'
  ms.value = { name: m?.name ?? '', target_date: m?.target_date ?? '' }
}
async function saveMilestone() {
  if (!ms.value.name.trim()) return
  error.value = ''
  const body = { name: ms.value.name.trim(), target_date: ms.value.target_date || null }
  try {
    if (editing.value === 'new') await post(`${base.value}/milestones`, body)
    else await patch(`${base.value}/milestones/${editing.value}`, body)
    editing.value = null
    await refresh()
  } catch (e) { error.value = e instanceof ApiError ? e.message : 'Could not save the milestone.' }
}
async function removeMilestone(m: Milestone) {
  if (!confirm(`Delete the milestone “${m.name}”? Its work items stay in the project.`)) return
  await del(`${base.value}/milestones/${m.id}`)
  await Promise.all([refresh(), qc.invalidateQueries({ queryKey: ['project-items', props.org] })])
}

// Add an existing work item by key.
const addKey = ref('')
async function addItem() {
  const k = addKey.value.trim().toUpperCase()
  if (!k) return
  error.value = ''
  try {
    await patch(`${orgPath(props.org)}/issues/${k}`, { project: p.value!.id })
    addKey.value = ''
    await Promise.all([refresh(), qc.invalidateQueries({ queryKey: ['project-items', props.org, p.value!.id] }), qc.invalidateQueries({ queryKey: ['issue', props.org, k] })])
  } catch (e) { error.value = e instanceof ApiError ? (e.status === 404 ? `No work item ${k}` : e.message) : 'Could not add it.' }
}

const copied = ref(false)
async function share() {
  await navigator.clipboard?.writeText(location.href).catch(() => {})
  copied.value = true; setTimeout(() => (copied.value = false), 1500)
}
async function remove() {
  if (!confirm(`Delete the project “${p.value!.name}”? Its work items stay in their spaces.`)) return
  await del(base.value)
  await refresh()
  router.replace(`/${props.org}/projects`)
}
const openIds = computed(() => (p.value ? [p.value.id] : []))
const dt = 'self-start py-2.5 text-sm font-medium text-subtle'
const trigger = '-ml-1 flex min-h-8 w-full min-w-0 items-center gap-2 rounded-md pl-1 pr-2 py-1.5 text-left hover:bg-hover'
const field = '-ml-1 h-8 w-full rounded-md bg-transparent px-1 text-sm text-text outline-none placeholder:text-subtle hover:bg-hover focus:bg-input focus:ring-1 focus:ring-focus'
const sectionBtn = 'flex items-center gap-1 rounded-md font-semibold text-text hover:bg-hover'
const panelBtn = 'flex h-11 w-full items-center justify-between rounded-md px-4 text-sm font-semibold text-text hover:bg-hover'
</script>

<template>
  <div v-if="project.isError.value" class="p-10 text-center text-subtle">{{ project.error.value?.message }}</div>
  <div v-else-if="p" class="flex h-full min-h-0 max-lg:flex-col max-lg:overflow-y-auto">
    <div class="flex min-w-0 flex-1 flex-col overflow-y-auto px-6 pb-6 pt-5 max-lg:overflow-visible max-sm:px-4">
      <nav class="mb-1 flex items-center gap-2 text-sm text-subtle" aria-label="Breadcrumb">
        <RouterLink :to="`/${org}/projects`" class="hover:underline">Projects</RouterLink><span>/</span>
      </nav>
      <div class="flex items-center gap-2">
      <PlanIcon :icon="p.icon" :color="p.color" :size="24" />
      <textarea v-model="name" rows="1" :readonly="!canWrite" aria-label="Project name" maxlength="100"
        class="-mx-1 min-w-0 flex-1 resize-none rounded-md border-2 border-transparent bg-transparent px-1 text-xl font-semibold leading-7 text-text outline-none field-sizing-content hover:bg-hover focus:border-focus focus:bg-input"
        @blur="saveName" @keydown.enter.prevent="($event.target as HTMLElement).blur()" @keydown.esc.prevent="name = p.name; ($event.target as HTMLElement).blur()" />
      </div>

      <div class="-mx-1 mb-5 mt-3 flex items-center gap-1 overflow-x-auto border-b border-border pb-2" role="tablist">
        <button v-for="t in ([['overview', 'Overview', LayoutDashboard], ['items', 'Work items', ListChecks], ['updates', 'Updates', MessageSquare]] as const)" :key="t[0]" role="tab" :aria-selected="tab === t[0]" class="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors" :class="tab === t[0] ? 'bg-selected text-selected-text' : 'text-subtle hover:bg-hover hover:text-text'" @click="setTab(t[0])">
          <component :is="t[2]" :size="16" /> {{ t[1] }}<span v-if="t[0] === 'items'" class="text-xs text-subtlest">{{ p.progress.total }}</span>
        </button>
      </div>
      <p v-if="error" class="mb-3 text-sm text-danger" role="alert">{{ error }}</p>

      <template v-if="tab === 'overview'">
        <section class="mb-6">
          <button :class="sectionBtn" class="mb-1" @click="toggle('description')"><component :is="open.description ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /> Description</button>
          <RichText v-if="open.description" v-model="description" :editable="canWrite" :placeholder="canWrite ? 'Add a description… Goals, scope, links' : 'No description'" @blur="saveDescription" />
        </section>

        <section class="mb-6">
          <div class="mb-2 flex items-center gap-1">
            <button :class="sectionBtn" @click="toggle('milestones')"><component :is="open.milestones ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /> Milestones</button>
            <button v-if="canWrite" class="btn btn-subtle btn-icon btn-sm ml-auto w-6" aria-label="Add milestone" title="Add milestone" @click="editMilestone()"><Plus :size="16" /></button>
          </div>
          <div v-if="open.milestones" class="overflow-x-auto rounded-md border border-border">
            <table class="w-full min-w-[560px] border-collapse text-sm">
              <thead><tr><th class="table-head pl-3">Milestone</th><th class="table-head w-40">Target date</th><th class="table-head w-52">Progress</th><th class="table-head w-20" /></tr></thead>
              <tbody>
                <tr v-for="m in p.milestones" :key="m.id" class="group h-10 border-t border-border hover:bg-hover">
                  <template v-if="editing === m.id">
                    <td class="pl-3 pr-2"><input v-model="ms.name" class="input h-8!" maxlength="100" aria-label="Milestone name" autofocus @keydown.enter="saveMilestone" @keydown.esc="editing = null" /></td>
                    <td class="px-2"><input v-model="ms.target_date" type="date" class="input h-8!" aria-label="Target date" /></td>
                    <td />
                    <td class="px-2"><div class="flex justify-end gap-0.5">
                      <button class="btn btn-primary btn-icon btn-sm" aria-label="Save" :disabled="!ms.name.trim()" @click="saveMilestone"><Check :size="14" /></button>
                      <button class="btn btn-subtle btn-icon btn-sm" aria-label="Cancel" @click="editing = null"><X :size="14" /></button>
                    </div></td>
                  </template>
                  <template v-else>
                    <td class="pl-3 pr-2"><span class="flex items-center gap-2"><Diamond :size="14" class="shrink-0 text-subtle" :fill="m.progress.total && m.progress.done === m.progress.total ? 'currentColor' : 'none'" /><span class="truncate text-text">{{ m.name }}</span></span></td>
                    <td class="px-2" :class="m.target_date ? 'text-text' : 'text-subtle'">{{ m.target_date ? shortDate(m.target_date) : 'None' }}</td>
                    <td class="px-2"><ProgressBar :progress="m.progress" /></td>
                    <td class="px-2"><div v-if="canWrite" class="flex justify-end gap-0.5">
                      <button class="btn btn-subtle btn-icon btn-sm invisible group-hover:visible" :aria-label="`Edit ${m.name}`" @click="editMilestone(m)"><Pencil :size="13" /></button>
                      <button class="btn btn-subtle btn-icon btn-sm invisible group-hover:visible" :aria-label="`Delete ${m.name}`" @click="removeMilestone(m)"><Trash2 :size="13" /></button>
                    </div></td>
                  </template>
                </tr>
                <tr v-if="editing === 'new'" class="h-10 border-t border-border">
                  <td class="pl-3 pr-2"><input v-model="ms.name" class="input h-8!" maxlength="100" placeholder="Milestone name" aria-label="Milestone name" autofocus @keydown.enter="saveMilestone" @keydown.esc="editing = null" /></td>
                  <td class="px-2"><input v-model="ms.target_date" type="date" class="input h-8!" aria-label="Target date" /></td>
                  <td />
                  <td class="px-2"><div class="flex justify-end gap-0.5">
                    <button class="btn btn-primary btn-icon btn-sm" aria-label="Add milestone" :disabled="!ms.name.trim()" @click="saveMilestone"><Check :size="14" /></button>
                    <button class="btn btn-subtle btn-icon btn-sm" aria-label="Cancel" @click="editing = null"><X :size="14" /></button>
                  </div></td>
                </tr>
                <tr v-if="!p.milestones.length && editing !== 'new'" class="border-t border-border"><td colspan="4" class="px-3 py-4 text-center text-subtlest">No milestones. Break the project into checkpoints with target dates.</td></tr>
              </tbody>
            </table>
            <button v-if="canWrite && editing !== 'new'" class="flex h-10 w-full items-center gap-2 border-t border-border px-3 text-sm text-subtle hover:bg-hover" @click="editMilestone()"><Plus :size="16" /> Add milestone</button>
          </div>
        </section>

        <section v-if="p.latest_update" class="mb-6">
          <div class="mb-2 flex items-center gap-2">
            <button :class="sectionBtn" @click="toggle('update')"><component :is="open.update ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /> Latest update</button>
            <HealthBadge :health="p.latest_update.health" />
            <button class="link ml-auto text-sm" @click="setTab('updates')">View all</button>
          </div>
          <div v-if="open.update" class="rounded-md border border-border p-4">
            <div class="mb-2 flex items-center gap-2 text-sm"><Avatar :person="p.latest_update.author" :size="20" /><span class="text-text">{{ p.latest_update.author?.display_name ?? 'Someone' }}</span>
              <span class="text-subtlest" :title="dateTime(p.latest_update.created_at)">{{ ago(p.latest_update.created_at) }}</span></div>
            <RichText v-if="p.latest_update.body" :model-value="p.latest_update.body" :editable="false" />
          </div>
        </section>
      </template>

      <template v-else-if="tab === 'items'">
        <form v-if="canWrite" class="mb-3 flex flex-wrap gap-2" @submit.prevent="addItem">
          <input v-model="addKey" class="input h-8! w-56 uppercase" placeholder="Add work item by key, e.g. PAY-12" aria-label="Work item key" />
          <button class="btn btn-sm h-8!" :disabled="!addKey.trim()"><Plus :size="14" /> Add</button>
          <span class="self-center text-xs text-subtlest">Child work items come along. You can also set the project from any work item.</span>
        </form>
        <Timeline :org="org" :projects="[p]" :open="openIds" :editable="canWrite" class="min-h-[420px] flex-1" />
      </template>

      <UpdatesFeed v-else :org="org" kind="projects" :id="p.id" :can-write="canWrite" />
    </div>

    <!-- Side column, as on a work item. -->
    <aside class="w-[380px] shrink-0 overflow-y-auto border-l border-border px-6 py-6 text-sm max-lg:w-full max-lg:overflow-visible max-lg:border-l-0 max-lg:border-t max-sm:px-4">
      <div class="mb-4 flex items-center gap-2">
        <PlanStatus :status="p.status" variant="button" :editable="canWrite" @change="(s) => save({ status: s })" />
        <HealthBadge :health="p.health" />
        <button class="btn btn-subtle btn-icon ml-auto" :title="copied ? 'Link copied' : 'Copy link'" aria-label="Copy link" @click="share"><Link2 :size="16" /></button>
        <Popover align="end" :width="200">
          <template #trigger><button class="btn btn-subtle btn-icon" aria-label="More actions"><Ellipsis :size="16" /></button></template>
          <template #default="{ close }">
            <button v-if="canWrite" type="button" class="menu-item" @click="close(); setTab('updates')">Post an update</button>
            <button type="button" class="menu-item" @click="close(); share()"><Link2 :size="16" /> Copy link</button>
            <button v-if="p.can_delete" type="button" class="menu-item text-danger" @click="close(); remove()"><Trash2 :size="16" /> Delete</button>
          </template>
        </Popover>
      </div>

      <section class="mb-4 rounded-md border border-border">
      <button :class="panelBtn" :aria-expanded="open.details" @click="toggle('details')">Details <component :is="open.details ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /></button>
      <dl v-if="open.details" class="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-x-3 border-t border-border px-4 py-2">
        <dt :class="dt">Lead</dt>
        <dd class="min-w-0 [&>span]:flex">
          <UserPicker :org="org" :current="p.lead" :disabled="!canWrite" @pick="(id) => save({ lead_id: id })">
            <button type="button" :class="trigger"><Avatar :person="p.lead" :size="24" /><span class="truncate" :class="!p.lead && 'text-subtle'">{{ p.lead?.display_name ?? 'Unassigned' }}</span></button>
          </UserPicker>
        </dd>

        <dt :class="dt">Members</dt>
        <dd class="min-w-0 [&>span]:flex">
          <Popover v-if="canWrite" :width="240">
            <template #trigger><button type="button" :class="trigger" aria-label="Members">
              <span v-if="p.members?.length" class="flex -space-x-1.5"><Avatar v-for="m in p.members.slice(0, 8)" :key="m.id" :person="m" :size="24" class="ring-2 ring-[var(--surface)]" /></span>
              <span v-else class="text-subtle">None</span>
            </button></template>
            <button v-for="m in members.data.value" :key="m.id" type="button" class="menu-item" :aria-selected="p.members?.some((x) => x.id === m.id)" @click="toggleMember(m.id)">
              <Avatar :person="m" :size="20" /><span class="flex-1 truncate">{{ m.display_name }}</span><Check v-if="p.members?.some((x) => x.id === m.id)" :size="16" />
            </button>
          </Popover>
          <div v-else class="flex -space-x-1.5 py-1.5"><Avatar v-for="m in p.members" :key="m.id" :person="m" :size="24" /></div>
        </dd>

        <dt :class="dt">Priority</dt>
        <dd class="min-w-0 [&>span]:flex">
          <Popover v-if="canWrite" :width="180">
            <template #trigger><button type="button" :class="trigger"><PriorityIcon :priority="priorityName(p.priority)" /><span :class="!p.priority && 'text-subtle'">{{ p.priority ? priorities.find((x) => x.v === p!.priority)?.label : 'None' }}</span></button></template>
            <template #default="{ close }">
              <button v-for="x in priorities" :key="x.v" type="button" class="menu-item" :aria-selected="p.priority === x.v" @click="close(); save({ priority: x.v })"><PriorityIcon :priority="priorityName(x.v)" /><span :class="!x.v && 'pl-5'">{{ x.v ? x.label : 'None' }}</span></button>
            </template>
          </Popover>
          <div v-else class="flex items-center gap-2 py-1.5"><PriorityIcon :priority="priorityName(p.priority)" />{{ p.priority ? priorities.find((x) => x.v === p!.priority)?.label : 'None' }}</div>
        </dd>

        <dt :class="dt">Start date</dt>
        <dd class="min-w-0 [&>span]:flex"><input type="date" :class="field" :value="p.start_date ?? ''" :readonly="!canWrite" aria-label="Start date" @change="save({ start_date: ($event.target as HTMLInputElement).value || null })" /></dd>
        <dt :class="dt">Target date</dt>
        <dd class="min-w-0 [&>span]:flex"><input type="date" :class="field" :value="p.target_date ?? ''" :readonly="!canWrite" aria-label="Target date" @change="save({ target_date: ($event.target as HTMLInputElement).value || null })" /></dd>

        <dt :class="dt">Initiatives</dt>
        <dd class="min-w-0 [&>span]:flex">
          <Popover v-if="canWrite" :width="260">
            <template #trigger><button type="button" :class="trigger" class="flex-wrap" aria-label="Initiatives">
              <span v-for="n in p.initiatives" :key="n.id" class="chip whitespace-nowrap"><PlanIcon :icon="n.icon" :color="n.color" :size="14" />{{ n.name }}</span>
              <span v-if="!p.initiatives.length" class="text-subtle">None</span>
            </button></template>
            <button v-for="n in initiatives.data.value" :key="n.id" type="button" class="menu-item" :aria-selected="p.initiatives.some((x) => x.id === n.id)" @click="toggleInitiative(n.id)">
              <PlanIcon :icon="n.icon" :color="n.color" :size="18" /><span class="flex-1 truncate">{{ n.name }}</span><Check v-if="p.initiatives.some((x) => x.id === n.id)" :size="16" />
            </button>
            <p v-if="!initiatives.data.value?.length" class="px-3 py-1.5 text-subtlest">No initiatives yet</p>
          </Popover>
          <div v-else class="flex flex-wrap gap-1 py-1.5"><RouterLink v-for="n in p.initiatives" :key="n.id" :to="`/${org}/initiatives/${n.id}`" class="chip">{{ n.name }}</RouterLink><span v-if="!p.initiatives.length" class="text-subtle">None</span></div>
        </dd>

        <dt :class="dt">Spaces</dt>
        <dd class="flex flex-wrap gap-1 py-1.5">
          <RouterLink v-for="s in p.spaces" :key="s.key" :to="`/${org}/spaces/${s.key}`" class="chip hover:bg-hover">{{ s.name }}</RouterLink>
          <span v-if="!p.spaces?.length" class="text-subtle">None yet</span>
        </dd>

        <dt :class="dt">Summary</dt>
        <dd class="min-w-0 [&>span]:flex"><input v-model="summary" :class="field" :readonly="!canWrite" placeholder="None" aria-label="Summary" maxlength="255" @blur="saveSummary" @keydown.enter="($event.target as HTMLInputElement).blur()" /></dd>

        <dt :class="dt">Icon</dt>
        <dd class="min-w-0 [&>span]:flex">
          <Popover v-if="canWrite" :width="236">
            <template #trigger><button type="button" :class="trigger" aria-label="Icon and colour"><PlanIcon :icon="p.icon" :color="p.color" :size="24" /></button></template>
            <div class="p-2">
              <div class="mb-2 grid grid-cols-6 gap-1">
                <button v-for="(_, k) in icons" :key="k" type="button" class="flex size-8 items-center justify-center rounded-md hover:bg-hover" :class="p.icon === k && 'bg-selected'" :aria-label="k" @click="save({ icon: k })"><PlanIcon :icon="k" :color="p.color" :size="24" /></button>
              </div>
              <div class="grid grid-cols-10 gap-1">
                <button v-for="c in colors" :key="c" type="button" class="size-5 rounded-full ring-offset-2 ring-offset-[var(--overlay)]" :class="p.color === c && 'ring-2 ring-focus'" :style="{ background: c }" :aria-label="c" @click="save({ color: c })" />
              </div>
            </div>
          </Popover>
          <div v-else class="py-1.5"><PlanIcon :icon="p.icon" :color="p.color" :size="24" /></div>
        </dd>
      </dl>
      </section>

      <section class="mb-4 rounded-md border border-border">
      <button :class="panelBtn" :aria-expanded="open.progress" @click="toggle('progress')">Progress <component :is="open.progress ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /></button>
      <div v-if="open.progress" class="border-t border-border px-4 py-3">
        <ProgressBar :progress="p.progress" />
        <p class="mt-2 text-xs text-subtle">{{ p.progress.done }} of {{ p.progress.total }} work items done · {{ p.progress.started }} in progress · {{ percent(p.progress) }}%</p>
      </div>
      </section>

      <div class="space-y-1 px-1 text-xs text-subtlest">
        <p :title="dateTime(p.created_at)">Created {{ ago(p.created_at) }}</p>
        <p :title="dateTime(p.updated_at)">Updated {{ ago(p.updated_at) }}</p>
      </div>
    </aside>
  </div>
</template>
