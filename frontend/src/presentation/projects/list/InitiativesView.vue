<script setup lang="ts">
// Initiatives group projects toward a larger goal, across every space.
import { ChevronDown, Compass, Layers, Plus, Telescope } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useOrgRole } from '@/application/identity';
import { UiButton, UiMenuItem, UiPopover, UiWelcome, UiPageHeader } from '@/shared/ui';
import { useInitiatives } from '@/application/projects/queries';
import PlanFormDialog from '../PlanFormDialog.vue';
import InitiativeTable from './InitiativeTable.vue';

const props = defineProps<{ org: string }>();
const initiatives = useInitiatives(() => props.org);
const { canWrite } = useOrgRole(() => props.org);
type Filter = 'active' | 'planned' | 'completed' | 'all';
const filter = ref<Filter>('all');
const title = (f: Filter) => f[0]!.toUpperCase() + f.slice(1);
const rows = computed(() =>
  (initiatives.data.value ?? []).filter((n) => filter.value === 'all' || n.status === filter.value),
);
const creating = ref(false);
// No initiatives at all, as opposed to none with the chosen status.
const empty = computed(() => initiatives.data.value?.length === 0);
const welcome = [
  { icon: Layers, text: 'Several projects under one goal' },
  { icon: Compass, text: 'Planned, active or completed, with the dates they aim for' },
  { icon: Telescope, text: 'One view of the big picture across every space' },
];
</script>

<template>
  <UiWelcome
    v-if="empty"
    eyebrow="Initiatives"
    title="Line your projects up behind a goal."
    description="An initiative groups the projects that serve a larger company goal, so you can see how the big picture moves, not just each project on its own."
    :points="welcome"
  >
    <UiButton v-if="canWrite" variant="primary" size="lg" @click="creating = true"
      ><Plus :size="18" /> Create your first initiative</UiButton
    >
    <p v-else class="text-sm text-subtlest">Members can create initiatives.</p>
  </UiWelcome>
  <div v-else class="page">
    <UiPageHeader title="Initiatives" class="mb-5">
      <template #actions>
        <UiButton v-if="canWrite" variant="primary" @click="creating = true"
          ><Plus :size="16" /> New initiative</UiButton
        >
      </template>
    </UiPageHeader>
    <div class="mb-4 flex items-center gap-2">
      <UiPopover :width="200">
        <template #trigger
          ><UiButton :class="filter !== 'all' && 'bg-selected! text-selected-text!'"
            >Status: {{ title(filter) }} <ChevronDown :size="16" /></UiButton
        ></template>
        <template #default="{ close }">
          <UiMenuItem
            v-for="f in ['all', 'active', 'planned', 'completed'] as const"
            :key="f"
            :selected="filter === f"
            @click="
              close();
              filter = f;
            "
            >{{ title(f) }}</UiMenuItem
          >
        </template>
      </UiPopover>
    </div>
    <p v-if="initiatives.isError.value" class="error-text" role="alert">
      {{ initiatives.error.value?.message }}
    </p>
    <InitiativeTable
      :org="org"
      :initiatives="rows"
      :empty="
        initiatives.data.value?.length
          ? 'No initiatives match.'
          : 'No initiatives yet. Initiatives group projects toward a company goal.'
      "
    />
  </div>
  <PlanFormDialog v-if="creating" :org="org" kind="initiative" @close="creating = false" />
</template>
