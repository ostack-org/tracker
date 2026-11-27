<script setup lang="ts">
// The work item's project and milestone, shown in its details.
import { computed } from 'vue';
import type { PlanningSlotProps } from '@/presentation/issues';
import { useProjects } from '@/application/projects/queries';
import MilestoneField from './MilestoneField.vue';
import ProjectField from './ProjectField.vue';

const props = defineProps<PlanningSlotProps & { org: string }>();
const projects = useProjects(() => props.org);
const milestones = computed(
  () => projects.data.value?.find((p) => p.id === props.issue.project?.id)?.milestones ?? [],
);
</script>

<template>
  <ProjectField
    :org="org"
    :issue="issue"
    :editable="canEdit"
    :projects="projects.data.value"
    @change="(id) => update({ project: id })"
  />
  <MilestoneField
    v-if="issue.project"
    :issue="issue"
    :editable="canEdit"
    :milestones="milestones"
    @change="(id) => update({ milestone: id })"
  />
</template>
