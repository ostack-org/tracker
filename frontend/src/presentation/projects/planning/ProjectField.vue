<script setup lang="ts">
import { computed } from 'vue';
import type { Issue } from '@/domain/issues';
import { UiMenuItem, UiPopover, UiProperty } from '@/shared/ui';
import { isFinished } from '@/domain/projects/plan';
import type { Project } from '@/domain/projects/types';
import PlanIcon from '../marks/PlanIcon.vue';

const props = defineProps<{
  org: string;
  issue: Issue;
  editable: boolean;
  projects: Project[] | undefined;
}>();
const emit = defineEmits<{ change: [id: string | null] }>();
const choices = computed(() =>
  props.projects?.filter((p) => !isFinished(p.status) || p.id === props.issue.project?.id),
);
</script>

<template>
  <UiProperty label="Project">
    <UiPopover v-if="editable" :width="280">
      <template #trigger
        ><button type="button" class="field-button">
          <template v-if="issue.project"
            ><PlanIcon :icon="issue.project.icon" :color="issue.project.color" :size="18" />{{
              issue.project.name
            }}</template
          ><span v-else class="text-subtle">None</span>
        </button></template
      >
      <template #default="{ close }">
        <UiMenuItem
          :selected="!issue.project"
          @click="
            close();
            emit('change', null);
          "
          >None</UiMenuItem
        >
        <UiMenuItem
          v-for="p in choices"
          :key="p.id"
          :selected="issue.project?.id === p.id"
          check
          @click="
            close();
            emit('change', p.id);
          "
        >
          <PlanIcon :icon="p.icon" :color="p.color" :size="18" /><span class="flex-1 truncate">{{
            p.name
          }}</span>
        </UiMenuItem>
        <p v-if="!projects?.length" class="px-3 py-2 text-subtlest">No projects yet</p>
      </template>
    </UiPopover>
    <div v-else class="flex items-center gap-2 py-1.5">
      <template v-if="issue.project"
        ><PlanIcon :icon="issue.project.icon" :color="issue.project.color" :size="18" /><RouterLink
          :to="`/${org}/projects/${issue.project.id}`"
          class="link"
          >{{ issue.project.name }}</RouterLink
        ></template
      ><span v-else class="text-subtle">None</span>
    </div>
  </UiProperty>
</template>
