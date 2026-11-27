<script setup lang="ts">
import { useRouter } from 'vue-router';
import { UiPersonName } from '@/shared/ui';
import { shortDate } from '@/shared/lib/format';
import type { Initiative } from '@/domain/projects/types';
import HealthBadge from '../marks/HealthBadge.vue';
import PlanIcon from '../marks/PlanIcon.vue';
import PlanStatus from '../marks/PlanStatus.vue';
import ProgressBar from '../marks/ProgressBar.vue';

defineProps<{ org: string; initiatives: Initiative[]; empty: string }>();
const router = useRouter();
</script>

<template>
  <div class="overflow-x-auto rounded-md border border-border">
    <table class="w-full min-w-[820px] border-collapse text-sm">
      <thead>
        <tr>
          <th class="table-head pl-3">Initiative</th>
          <th class="table-head w-32">Health</th>
          <th class="table-head w-24">Projects</th>
          <th class="table-head w-44">Owner</th>
          <th class="table-head w-32">Target date</th>
          <th class="table-head w-28">Status</th>
          <th class="table-head w-44">Progress</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="n in initiatives"
          :key="n.id"
          class="h-10 cursor-pointer border-t border-border hover:bg-hover"
          @click="router.push(`/${org}/initiatives/${n.id}`)"
        >
          <td class="pl-3 pr-2">
            <div class="flex min-w-0 items-center gap-2.5">
              <PlanIcon :icon="n.icon" :color="n.color" :size="20" />
              <div class="min-w-0">
                <RouterLink
                  :to="`/${org}/initiatives/${n.id}`"
                  class="block truncate font-medium text-text hover:underline"
                  @click.stop
                  >{{ n.name }}</RouterLink
                >
              </div>
            </div>
          </td>
          <td class="px-2"><HealthBadge :health="n.health" empty="–" /></td>
          <td class="px-2">{{ n.project_count }}</td>
          <td class="px-2">
            <div class="flex items-center gap-2"><UiPersonName :person="n.owner" :size="22" /></div>
          </td>
          <td class="px-2" :class="n.target_date ? 'text-text' : 'text-subtlest'">
            {{ n.target_date ? shortDate(n.target_date) : '–' }}
          </td>
          <td class="px-2"><PlanStatus :status="n.status" /></td>
          <td class="px-2"><ProgressBar :progress="n.progress" /></td>
        </tr>
        <tr v-if="!initiatives.length">
          <td colspan="7" class="p-10 text-center text-subtlest">{{ empty }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
