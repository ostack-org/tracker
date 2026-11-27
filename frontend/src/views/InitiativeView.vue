<script setup lang="ts">
// One initiative, laid out like a work item: its projects as a list or on a
// timeline, updates, and a Details panel on the right.
import { useQueryClient } from '@tanstack/vue-query'
import { Box, Check, ChevronDown, ChevronRight, Ellipsis, GanttChart, Link2, List, MessageSquare, Plus, Trash2 } from 'lucide-vue-next'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError, del, patch } from '@/api/client'
import { org as orgPath, useInitiative, useProjects } from '@/api/queries'
import { useSession } from '@/stores/session'
import { ago, dateTime } from '@/lib/format'
import { colors, icons, percent } from '@/lib/plan'
import Avatar from '@/components/Avatar.vue'
import Popover from '@/components/Popover.vue'
import UserPicker from '@/components/UserPicker.vue'
import HealthBadge from '@/components/plan/HealthBadge.vue'
import PlanForm from '@/components/plan/PlanForm.vue'
import PlanIcon from '@/components/plan/PlanIcon.vue'
import PlanStatus from '@/components/plan/PlanStatus.vue'
import ProgressBar from '@/components/plan/ProgressBar.vue'
import ProjectTable from '@/components/plan/ProjectTable.vue'
import Timeline from '@/components/plan/Timeline.vue'
import UpdatesFeed from '@/components/plan/UpdatesFeed.vue'
const RichText = defineAsyncComponent(() => import('@/components/RichText.vue'))

const props = defineProps<{ org: string; id: string }>()
const route = useRoute(), router = useRouter()
const qc = useQueryClient()
const session = useSession()
const initiative = useInitiative(() => props.org, () => props.id)
const allProjects = useProjects(() => props.org)
const n = computed(() => initiative.data.value)
const role = computed(() => session.orgs.find((o) => o.subdomain === props.org)?.role)
const canWrite = computed(() => role.value !== 'guest' && role.value !== 'placeholder')

type Tab = 'projects' | 'updates'
const tab = computed<Tab>(() => (route.query.tab === 'updates' ? 'updates' : 'projects'))
const setTab = (t: Tab) => router.replace({ query: { ...route.query, tab: t === 'projects' ? undefined : t } })
const view = ref<'list' | 'timeline'>('timeline')
const open = ref({ description: true, details: true, progress: true })
const toggle = (k: keyof typeof open.value) => (open.value[k] = !open.value[k])

const error = ref('')
const base = computed(() => `${orgPath(props.org)}/initiatives/${n.value?.id ?? props.id}`)
const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['initiative', props.org] }), qc.invalidateQueries({ queryKey: ['initiatives', props.org] }),
  qc.invalidateQueries({ queryKey: ['projects', props.org] }), qc.invalidateQueries({ queryKey: ['project', props.org] })])
async function save(body: Record<string, unknown>) {
  error.value = ''
  try { await patch(base.value, body); await refresh() } catch (e) { error.value = e instanceof ApiError ? e.message : 'Could not save.' }
}
const name = ref(''), summary = ref(''), description = ref('')
watch(n, (v) => { if (v) { name.value = v.name; summary.value = v.summary ?? ''; description.value = v.description ?? '' } }, { immediate: true })
const saveName = () => { const t = name.value.trim(); if (!t) name.value = n.value!.name; else if (t !== n.value!.name) save({ name: t }) }
const saveSummary = () => { if (summary.value.trim() !== (n.value!.summary ?? '')) save({ summary: summary.value.trim() || null }) }
const saveDescription = () => { if (description.value !== (n.value!.description ?? '')) save({ description: description.value || null }) }

const linked = computed(() => new Set(n.value?.projects?.map((p) => p.id) ?? []))
const toggleProject = (id: string) => {
  const cur = [...linked.value]
  save({ projects: linked.value.has(id) ? cur.filter((x) => x !== id) : [...cur, id] })
}
const creating = ref(false)
const copied = ref(false)
async function share() {
  await navigator.clipboard?.writeText(location.href).catch(() => {})
  copied.value = true; setTimeout(() => (copied.value = false), 1500)
}
async function remove() {
  if (!confirm(`Delete the initiative “${n.value!.name}”? Its projects stay.`)) return
  await del(base.value)
  await refresh()
  router.replace(`/${props.org}/initiatives`)
}
const dt = 'self-start py-2.5 text-sm font-medium text-subtle'
const trigger = '-ml-1 flex min-h-8 w-full min-w-0 items-center gap-2 rounded-md pl-1 pr-2 py-1.5 text-left hover:bg-hover'
const field = '-ml-1 h-8 w-full rounded-md bg-transparent px-1 text-sm text-text outline-none placeholder:text-subtle hover:bg-hover focus:bg-input focus:ring-1 focus:ring-focus'
const sectionBtn = 'flex items-center gap-1 rounded-md font-semibold text-text hover:bg-hover'
const panelBtn = 'flex h-11 w-full items-center justify-between rounded-md px-4 text-sm font-semibold text-text hover:bg-hover'
</script>

<template>
  <div v-if="initiative.isError.value" class="p-10 text-center text-subtle">{{ initiative.error.value?.message }}</div>
  <div v-else-if="n" class="flex h-full min-h-0 max-lg:flex-col max-lg:overflow-y-auto">
    <div class="flex min-w-0 flex-1 flex-col overflow-y-auto px-6 pb-6 pt-5 max-lg:overflow-visible max-sm:px-4">
      <nav class="mb-1 flex items-center gap-2 text-sm text-subtle" aria-label="Breadcrumb">
        <RouterLink :to="`/${org}/initiatives`" class="hover:underline">Initiatives</RouterLink><span>/</span>
      </nav>
      <div class="flex items-center gap-2">
      <PlanIcon :icon="n.icon" :color="n.color" :size="24" />
      <textarea v-model="name" rows="1" :readonly="!canWrite" aria-label="Initiative name" maxlength="100"
        class="-mx-1 min-w-0 flex-1 resize-none rounded-md border-2 border-transparent bg-transparent px-1 text-xl font-semibold leading-7 text-text outline-none field-sizing-content hover:bg-hover focus:border-focus focus:bg-input"
        @blur="saveName" @keydown.enter.prevent="($event.target as HTMLElement).blur()" @keydown.esc.prevent="name = n.name; ($event.target as HTMLElement).blur()" />
      </div>

      <section class="mb-6 mt-4">
        <button :class="sectionBtn" class="mb-1" @click="toggle('description')"><component :is="open.description ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /> Description</button>
        <RichText v-if="open.description" v-model="description" :editable="canWrite" :placeholder="canWrite ? 'Add a description… Why this matters and how you will know it worked' : 'No description'" @blur="saveDescription" />
      </section>

      <div class="-mx-1 mb-4 flex items-center gap-1 overflow-x-auto border-b border-border pb-2" role="tablist">
        <button role="tab" :aria-selected="tab === 'projects'" class="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors" :class="tab === 'projects' ? 'bg-selected text-selected-text' : 'text-subtle hover:bg-hover hover:text-text'" @click="setTab('projects')"><Box :size="16" /> Projects <span class="text-xs text-subtlest">{{ n.projects?.length ?? 0 }}</span></button>
        <button role="tab" :aria-selected="tab === 'updates'" class="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors" :class="tab === 'updates' ? 'bg-selected text-selected-text' : 'text-subtle hover:bg-hover hover:text-text'" @click="setTab('updates')"><MessageSquare :size="16" /> Updates</button>
      </div>
      <p v-if="error" class="mb-3 text-sm text-danger" role="alert">{{ error }}</p>

      <template v-if="tab === 'projects'">
        <div class="mb-3 flex flex-wrap items-center gap-2">
          <Popover v-if="canWrite" :width="280">
            <template #trigger><button class="btn btn-sm"><Plus :size="14" /> Add projects</button></template>
            <button v-for="p in allProjects.data.value" :key="p.id" class="menu-item" :aria-selected="linked.has(p.id)" @click="toggleProject(p.id)">
              <PlanIcon :icon="p.icon" :color="p.color" :size="18" /><span class="flex-1 truncate">{{ p.name }}</span><Check v-if="linked.has(p.id)" :size="16" />
            </button>
            <p v-if="!allProjects.data.value?.length" class="px-3 py-1.5 text-sm text-subtlest">No projects yet</p>
          </Popover>
          <button v-if="canWrite" class="btn btn-subtle btn-sm" @click="creating = true"><Plus :size="14" /> Create project</button>
          <div class="ml-auto flex rounded-md border border-border p-0.5" role="group" aria-label="View">
            <button v-for="v in [{ k: 'list', icon: List, label: 'List' }, { k: 'timeline', icon: GanttChart, label: 'Timeline' }] as const" :key="v.k"
              class="inline-flex h-7 items-center gap-1.5 rounded px-2 text-sm font-medium" :class="view === v.k ? 'bg-selected text-selected-text' : 'text-subtle hover:bg-hover'"
              :aria-pressed="view === v.k" @click="view = v.k"><component :is="v.icon" :size="15" /> {{ v.label }}</button>
          </div>
        </div>
        <ProjectTable v-if="view === 'list'" :org="org" :projects="n.projects ?? []" empty="No projects in this initiative yet." />
        <Timeline v-else :org="org" :projects="n.projects ?? []" :editable="canWrite" class="min-h-[380px] flex-1" />
      </template>
      <UpdatesFeed v-else :org="org" kind="initiatives" :id="n.id" :can-write="canWrite" />
    </div>

    <aside class="w-[380px] shrink-0 overflow-y-auto border-l border-border px-6 py-6 text-sm max-lg:w-full max-lg:overflow-visible max-lg:border-l-0 max-lg:border-t max-sm:px-4">
      <div class="mb-4 flex items-center gap-2">
        <PlanStatus :status="n.status" kind="initiative" variant="button" :editable="canWrite" @change="(s) => save({ status: s })" />
        <HealthBadge :health="n.health" />
        <button class="btn btn-subtle btn-icon ml-auto" :title="copied ? 'Link copied' : 'Copy link'" aria-label="Copy link" @click="share"><Link2 :size="16" /></button>
        <Popover align="end" :width="200">
          <template #trigger><button class="btn btn-subtle btn-icon" aria-label="More actions"><Ellipsis :size="16" /></button></template>
          <template #default="{ close }">
            <button v-if="canWrite" type="button" class="menu-item" @click="close(); setTab('updates')">Post an update</button>
            <button type="button" class="menu-item" @click="close(); share()"><Link2 :size="16" /> Copy link</button>
            <button v-if="n.can_delete" type="button" class="menu-item text-danger" @click="close(); remove()"><Trash2 :size="16" /> Delete</button>
          </template>
        </Popover>
      </div>

      <section class="mb-4 rounded-md border border-border">
      <button :class="panelBtn" :aria-expanded="open.details" @click="toggle('details')">Details <component :is="open.details ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /></button>
      <dl v-if="open.details" class="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-x-3 border-t border-border px-4 py-2">
        <dt :class="dt">Owner</dt>
        <dd class="min-w-0 [&>span]:flex">
          <UserPicker :org="org" :current="n.owner" :disabled="!canWrite" @pick="(id) => save({ owner_id: id })">
            <button type="button" :class="trigger"><Avatar :person="n.owner" :size="24" /><span class="truncate" :class="!n.owner && 'text-subtle'">{{ n.owner?.display_name ?? 'Unassigned' }}</span></button>
          </UserPicker>
        </dd>
        <dt :class="dt">Target date</dt>
        <dd class="min-w-0 [&>span]:flex"><input type="date" :class="field" :value="n.target_date ?? ''" :readonly="!canWrite" aria-label="Target date" @change="save({ target_date: ($event.target as HTMLInputElement).value || null })" /></dd>
        <dt :class="dt">Summary</dt>
        <dd class="min-w-0 [&>span]:flex"><input v-model="summary" :class="field" :readonly="!canWrite" placeholder="None" aria-label="Summary" maxlength="255" @blur="saveSummary" @keydown.enter="($event.target as HTMLInputElement).blur()" /></dd>
        <dt :class="dt">Icon</dt>
        <dd class="min-w-0 [&>span]:flex">
          <Popover v-if="canWrite" :width="236">
            <template #trigger><button type="button" :class="trigger" aria-label="Icon and colour"><PlanIcon :icon="n.icon" :color="n.color" :size="24" /></button></template>
            <div class="p-2">
              <div class="mb-2 grid grid-cols-6 gap-1">
                <button v-for="(_, k) in icons" :key="k" type="button" class="flex size-8 items-center justify-center rounded-md hover:bg-hover" :class="n.icon === k && 'bg-selected'" :aria-label="k" @click="save({ icon: k })"><PlanIcon :icon="k" :color="n.color" :size="24" /></button>
              </div>
              <div class="grid grid-cols-10 gap-1">
                <button v-for="c in colors" :key="c" type="button" class="size-5 rounded-full ring-offset-2 ring-offset-[var(--overlay)]" :class="n.color === c && 'ring-2 ring-focus'" :style="{ background: c }" :aria-label="c" @click="save({ color: c })" />
              </div>
            </div>
          </Popover>
          <div v-else class="py-1.5"><PlanIcon :icon="n.icon" :color="n.color" :size="24" /></div>
        </dd>
      </dl>
      </section>

      <section class="mb-4 rounded-md border border-border">
      <button :class="panelBtn" :aria-expanded="open.progress" @click="toggle('progress')">Progress <component :is="open.progress ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /></button>
      <div v-if="open.progress" class="border-t border-border px-4 py-3">
        <ProgressBar :progress="n.progress" />
        <p class="mt-2 text-xs text-subtle">{{ n.progress.done }} of {{ n.progress.total }} work items done across {{ n.project_count }} {{ n.project_count === 1 ? 'project' : 'projects' }} · {{ percent(n.progress) }}%</p>
      </div>
      </section>

      <div class="space-y-1 px-1 text-xs text-subtlest">
        <p :title="dateTime(n.created_at)">Created {{ ago(n.created_at) }}</p>
        <p :title="dateTime(n.updated_at)">Updated {{ ago(n.updated_at) }}</p>
      </div>
    </aside>
    <PlanForm v-if="creating" :org="org" kind="project" :initiative="n.id" @close="creating = false" />
  </div>
</template>
