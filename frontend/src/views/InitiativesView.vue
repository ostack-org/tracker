<script setup lang="ts">
// Initiatives group projects toward a larger goal, across every space.
import { ChevronDown, Plus } from 'lucide-vue-next'
import Popover from '@/components/Popover.vue'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useInitiatives } from '@/api/queries'
import { useSession } from '@/stores/session'
import { shortDate } from '@/lib/format'
import PlanStatus from '@/components/plan/PlanStatus.vue'
import Avatar from '@/components/Avatar.vue'
import HealthBadge from '@/components/plan/HealthBadge.vue'
import PlanForm from '@/components/plan/PlanForm.vue'
import PlanIcon from '@/components/plan/PlanIcon.vue'
import ProgressBar from '@/components/plan/ProgressBar.vue'

const props = defineProps<{ org: string }>()
const router = useRouter()
const session = useSession()
const initiatives = useInitiatives(() => props.org)
const role = computed(() => session.orgs.find((o) => o.subdomain === props.org)?.role)
const canWrite = computed(() => role.value !== 'guest' && role.value !== 'placeholder')
type Filter = 'active' | 'planned' | 'completed' | 'all'
const filter = ref<Filter>('all')
const rows = computed(() => (initiatives.data.value ?? []).filter((n) => filter.value === 'all' || n.status === filter.value))
const creating = ref(false)
</script>

<template>
  <div class="px-6 py-6 max-sm:px-4">
    <div class="mb-5 flex items-center gap-3">
      <h1 class="text-2xl font-medium text-text">Initiatives</h1>
      <button v-if="canWrite" class="btn btn-primary ml-auto" @click="creating = true"><Plus :size="16" /> New initiative</button>
    </div>
    <div class="mb-4 flex items-center gap-2">
      <Popover :width="200">
        <template #trigger><button class="btn" :class="filter !== 'all' && 'bg-selected! text-selected-text!'">Status: {{ filter[0]!.toUpperCase() + filter.slice(1) }} <ChevronDown :size="16" /></button></template>
        <template #default="{ close }">
          <button v-for="f in (['all', 'active', 'planned', 'completed'] as const)" :key="f" class="menu-item" :aria-selected="filter === f" @click="close(); filter = f">{{ f[0]!.toUpperCase() + f.slice(1) }}</button>
        </template>
      </Popover>
    </div>
    <p v-if="initiatives.isError.value" class="text-danger">{{ initiatives.error.value?.message }}</p>
    <div class="overflow-x-auto rounded-md border border-border">
      <table class="w-full min-w-[820px] border-collapse text-sm">
        <thead><tr>
          <th class="table-head pl-3">Initiative</th><th class="table-head w-32">Health</th><th class="table-head w-24">Projects</th>
          <th class="table-head w-44">Owner</th><th class="table-head w-32">Target date</th><th class="table-head w-28">Status</th><th class="table-head w-44">Progress</th>
        </tr></thead>
        <tbody>
          <tr v-for="n in rows" :key="n.id" class="h-10 cursor-pointer border-t border-border hover:bg-hover" @click="router.push(`/${org}/initiatives/${n.id}`)">
            <td class="pl-3 pr-2"><div class="flex min-w-0 items-center gap-2.5">
              <PlanIcon :icon="n.icon" :color="n.color" :size="20" />
              <div class="min-w-0">
                <RouterLink :to="`/${org}/initiatives/${n.id}`" class="block truncate font-medium text-text hover:underline" @click.stop>{{ n.name }}</RouterLink>
                              </div>
            </div></td>
            <td class="px-2"><HealthBadge :health="n.health" empty="–" /></td>
            <td class="px-2">{{ n.project_count }}</td>
            <td class="px-2"><div class="flex items-center gap-2"><Avatar :person="n.owner" :size="22" /><span class="truncate" :class="!n.owner && 'text-subtlest'">{{ n.owner?.display_name ?? 'Unassigned' }}</span></div></td>
            <td class="px-2" :class="n.target_date ? 'text-text' : 'text-subtlest'">{{ n.target_date ? shortDate(n.target_date) : '–' }}</td>
            <td class="px-2"><PlanStatus :status="n.status" /></td>
            <td class="px-2"><ProgressBar :progress="n.progress" /></td>
          </tr>
          <tr v-if="!rows.length"><td colspan="7" class="p-10 text-center text-subtlest">{{ initiatives.data.value?.length ? 'No initiatives match.' : 'No initiatives yet. Initiatives group projects toward a company goal.' }}</td></tr>
        </tbody>
      </table>
    </div>
    <PlanForm v-if="creating" :org="org" kind="initiative" @close="creating = false" />
  </div>
</template>
