<script setup lang="ts">
import { UiProperty, UiPropertyList } from '@/shared/ui';
import type { PlanEditor } from '@/application/projects/usePlanEditor';
import type { Project } from '@/domain/projects/types';
import DateProperty from '../record/DateProperty.vue';
import IconProperty from '../record/IconProperty.vue';
import PersonProperty from '../record/PersonProperty.vue';
import SummaryProperty from '../record/SummaryProperty.vue';
import InitiativesProperty from './InitiativesProperty.vue';
import MembersProperty from './MembersProperty.vue';
import PriorityProperty from './PriorityProperty.vue';

defineProps<{ org: string; project: Project; editor: PlanEditor; canWrite: boolean }>();
</script>

<template>
  <UiPropertyList>
    <PersonProperty
      label="Lead"
      :org="org"
      :person="project.lead"
      :editable="canWrite"
      @pick="(id) => editor.save({ lead_id: id })"
    />
    <MembersProperty :org="org" :project="project" :editor="editor" :editable="canWrite" />
    <PriorityProperty
      :value="project.priority"
      :editable="canWrite"
      @change="(v) => editor.save({ priority: v })"
    />
    <DateProperty
      label="Start date"
      :value="project.start_date"
      :editable="canWrite"
      @change="(v) => editor.save({ start_date: v })"
    />
    <DateProperty
      label="Target date"
      :value="project.target_date"
      :editable="canWrite"
      @change="(v) => editor.save({ target_date: v })"
    />
    <InitiativesProperty :org="org" :project="project" :editor="editor" :editable="canWrite" />
    <UiProperty label="Spaces" value-class="flex flex-wrap gap-1 py-1.5">
      <RouterLink
        v-for="s in project.spaces"
        :key="s.key"
        :to="`/${org}/spaces/${s.key}`"
        class="chip hover:bg-hover"
        >{{ s.name }}</RouterLink
      >
      <span v-if="!project.spaces?.length" class="text-subtle">None yet</span>
    </UiProperty>
    <SummaryProperty :editor="editor" :editable="canWrite" />
    <IconProperty
      :icon="project.icon"
      :color="project.color"
      :editable="canWrite"
      @change="editor.save"
    />
  </UiPropertyList>
</template>
