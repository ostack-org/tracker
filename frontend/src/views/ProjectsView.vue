<script setup lang="ts">
// Every project in the organization, as a list or on a timeline.
import { ChevronDown, GanttChart, List, Plus, Search } from 'lucide-vue-next'
import Popover from '@/components/Popover.vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useProjects } from '@/api/queries'
import { useSession } from '@/stores/session'
import PlanForm from '@/components/plan/PlanForm.vue'
import ProjectTable from '@/components/plan/ProjectTable.vue'
import Timeline from '@/components/plan/Timeline.vue'

const props = defineProps<{ org: string }>()
const route = useRoute(), router = useRouter()
const session = useSession()
const projects = useProjects(() => props.org)
const view = computed(() => (route.query.view === 'timeline' ? 'timeline' : 'list'))
const setView = (v: string) => router.replace({ query: { ...route.query, view: v === 'list' ? undefined : v } })
type Filter = 'active' | 'completed' | 'all'
const filter = ref<Filter>('active')
const labels: Record<Filter, string> = { active: 'Open', completed: 'Done', all: 'All' }
const q = ref('')
const creating = ref(false)
const role = computed(() => session.orgs.find((o) => o.subdomain === props.org)?.role)
const canWrite = computed(() => role.value !== 'guest' && role.value !== 'placeholder')
const rows = computed(() => {
  const t = q.value.trim().toLowerCase()
  return (projects.data.value ?? [])
    .filter((p) => filter.value === 'all' || (filter.value === 'completed') === ['completed', 'canceled'].includes(p.status))
    .filter((p) => !t || p.name.toLowerCase().includes(t) || p.summary?.toLowerCase().includes(t))
})
const count = (f: Filter) => (projects.data.value ?? []).filter((p) => f === 'all' || (f === 'completed') === ['completed', 'canceled'].includes(p.status)).length
</script>

<template>
  <div class="flex h-full flex-col px-6 py-6 max-sm:px-4">
    <div class="mb-5 flex items-center gap-3">
      <h1 class="text-2xl font-medium text-text">Projects</h1>
      <button v-if="canWrite" class="btn btn-primary ml-auto" @click="creating = true"><Plus :size="16" /> New project</button>
    </div>
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <div class="relative w-56">
        <Search :size="16" class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-subtle" />
        <input v-model="q" class="input pl-8" placeholder="Search projects" aria-label="Search projects" />
      </div>
      <Popover :width="200">
        <template #trigger><button class="btn" :class="filter !== 'all' && 'bg-selected! text-selected-text!'">Status: {{ labels[filter] }} <ChevronDown :size="16" /></button></template>
        <template #default="{ close }">
          <button v-for="f in (['active', 'completed', 'all'] as const)" :key="f" class="menu-item" :aria-selected="filter === f" @click="close(); filter = f">
            <span class="flex-1">{{ labels[f] }}</span><span class="text-xs text-subtlest">{{ count(f) }}</span>
          </button>
        </template>
      </Popover>
      <div class="ml-auto flex rounded-md border border-border p-0.5" role="group" aria-label="View">
        <button v-for="v in [{ k: 'list', icon: List, label: 'List' }, { k: 'timeline', icon: GanttChart, label: 'Timeline' }]" :key="v.k"
          class="inline-flex h-7 items-center gap-1.5 rounded px-2 text-sm font-medium" :class="view === v.k ? 'bg-selected text-selected-text' : 'text-subtle hover:bg-hover'"
          :aria-pressed="view === v.k" @click="setView(v.k)"><component :is="v.icon" :size="15" /> {{ v.label }}</button>
      </div>
    </div>
    <p v-if="projects.isError.value" class="text-danger">{{ projects.error.value?.message }}</p>
    <ProjectTable v-if="view === 'list'" :org="org" :projects="rows" :empty="projects.data.value?.length ? 'No projects match.' : 'No projects yet. Projects gather work from any space toward one goal.'" />
    <Timeline v-else :org="org" :projects="rows" :editable="canWrite" class="min-h-[420px] flex-1" />
    <PlanForm v-if="creating" :org="org" kind="project" @close="creating = false" />
  </div>
</template>
