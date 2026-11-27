<script setup lang="ts">
import { useRouter } from 'vue-router';
import { PriorityIcon } from '@/presentation/issues';
import { UiPersonName } from '@/shared/ui';
import { shortDate } from '@/shared/lib/format';
import { priorityName } from '@/domain/projects/plan';
import type { Project } from '@/domain/projects/types';
import HealthBadge from '../marks/HealthBadge.vue';
import PlanIcon from '../marks/PlanIcon.vue';
import PlanStatus from '../marks/PlanStatus.vue';
import ProgressBar from '../marks/ProgressBar.vue';

defineProps<{ org: string; projects: Project[]; empty?: string }>();
const router = useRouter();
</script>

<template>
  <div class="overflow-x-auto rounded-md border border-border">
    <table class="w-full min-w-[860px] border-collapse text-sm">
      <thead>
        <tr>
          <th class="table-head pl-3">Project</th>
          <th class="table-head w-32">Health</th>
          <th class="table-head w-20">Priority</th>
          <th class="table-head w-44">Lead</th>
          <th class="table-head w-32">Target date</th>
          <th class="table-head w-36">Status</th>
          <th class="table-head w-44">Progress</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="p in projects"
          :key="p.id"
          class="h-10 cursor-pointer border-t border-border hover:bg-hover"
          @click="router.push(`/${org}/projects/${p.id}`)"
        >
          <td class="pl-3 pr-2">
            <div class="flex min-w-0 items-center gap-2.5">
              <PlanIcon :icon="p.icon" :color="p.color" :size="20" />
              <div class="min-w-0 truncate">
                <RouterLink
                  :to="`/${org}/projects/${p.id}`"
                  class="block truncate font-medium text-text hover:underline"
                  @click.stop
                  >{{ p.name }}</RouterLink
                >
              </div>
            </div>
          </td>
          <td class="px-2"><HealthBadge :health="p.health" empty="–" /></td>
          <td class="px-2">
            <PriorityIcon v-if="p.priority" :priority="priorityName(p.priority)" /><span
              v-else
              class="text-subtlest"
              >–</span
            >
          </td>
          <td class="px-2">
            <div class="flex items-center gap-2"><UiPersonName :person="p.lead" :size="22" /></div>
          </td>
          <td class="px-2" :class="p.target_date ? 'text-text' : 'text-subtlest'">
            {{ p.target_date ? shortDate(p.target_date) : '–' }}
          </td>
          <td class="px-2"><PlanStatus :status="p.status" /></td>
          <td class="px-2"><ProgressBar :progress="p.progress" /></td>
        </tr>
        <tr v-if="!projects.length">
          <td colspan="7" class="p-10 text-center text-subtlest">{{ empty ?? 'No projects.' }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
