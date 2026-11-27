<script setup lang="ts">
import type { PlanEditor } from '@/application/projects/usePlanEditor';
import type { Project } from '@/domain/projects/types';
import DescriptionSection from '../record/DescriptionSection.vue';
import LatestUpdate from './LatestUpdate.vue';
import MilestonesSection from './MilestonesSection.vue';

defineProps<{ project: Project; editor: PlanEditor; canWrite: boolean }>();
const open = defineModel<{ description: boolean; milestones: boolean; update: boolean }>('open', {
  required: true,
});
const emit = defineEmits<{ viewUpdates: [] }>();
</script>

<template>
  <DescriptionSection
    v-model:open="open.description"
    :editor="editor"
    :can-write="canWrite"
    hint="Add a description… Goals, scope, links"
  />
  <MilestonesSection
    v-model:open="open.milestones"
    :milestones="project.milestones"
    :editor="editor"
    :can-write="canWrite"
  />
  <LatestUpdate
    v-if="project.latest_update"
    v-model:open="open.update"
    :update="project.latest_update"
    @view-all="emit('viewUpdates')"
  />
</template>
