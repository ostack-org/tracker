<script setup lang="ts">
import { UiMenuItem, UiPopover, UiProperty } from '@/shared/ui';
import { useInitiatives } from '@/application/projects/queries';
import type { PlanEditor } from '@/application/projects/usePlanEditor';
import { toggled } from '@/domain/projects/plan';
import type { Project } from '@/domain/projects/types';
import PlanIcon from '../marks/PlanIcon.vue';

const props = defineProps<{
  org: string;
  project: Project;
  editor: PlanEditor;
  editable: boolean;
}>();
const initiatives = useInitiatives(() => props.org);
const isLinked = (id: string) => props.project.initiatives.some((n) => n.id === id);
const toggle = (id: string) =>
  props.editor.save({
    initiatives: toggled(
      props.project.initiatives.map((n) => n.id),
      id,
    ),
  });
</script>

<template>
  <UiProperty label="Initiatives">
    <UiPopover v-if="editable" :width="260">
      <template #trigger
        ><button type="button" class="field-button flex-wrap" aria-label="Initiatives">
          <span v-for="n in project.initiatives" :key="n.id" class="chip whitespace-nowrap"
            ><PlanIcon :icon="n.icon" :color="n.color" :size="14" />{{ n.name }}</span
          >
          <span v-if="!project.initiatives.length" class="text-subtle">None</span>
        </button></template
      >
      <UiMenuItem
        v-for="n in initiatives.data.value"
        :key="n.id"
        :selected="isLinked(n.id)"
        check
        @click="toggle(n.id)"
      >
        <PlanIcon :icon="n.icon" :color="n.color" :size="18" /><span class="flex-1 truncate">{{
          n.name
        }}</span>
      </UiMenuItem>
      <p v-if="!initiatives.data.value?.length" class="px-3 py-1.5 text-subtlest">
        No initiatives yet
      </p>
    </UiPopover>
    <div v-else class="flex flex-wrap gap-1 py-1.5">
      <RouterLink
        v-for="n in project.initiatives"
        :key="n.id"
        :to="`/${org}/initiatives/${n.id}`"
        class="chip"
        >{{ n.name }}</RouterLink><span v-if="!project.initiatives.length" class="text-subtle"
        >None</span
      >
    </div>
  </UiProperty>
</template>
