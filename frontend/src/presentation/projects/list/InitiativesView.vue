<script setup lang="ts">
// Initiatives group projects toward a larger goal, across every space.
import { ChevronDown, Plus } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useOrgRole } from '@/application/identity';
import { UiButton, UiMenuItem, UiPopover } from '@/shared/ui';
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
</script>

<template>
  <div class="px-6 py-6 max-sm:px-4">
    <div class="mb-5 flex items-center gap-3">
      <h1 class="text-2xl font-medium text-text">Initiatives</h1>
      <UiButton v-if="canWrite" variant="primary" class="ml-auto" @click="creating = true"
        ><Plus :size="16" /> New initiative</UiButton
      >
    </div>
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
    <p v-if="initiatives.isError.value" class="text-danger">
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
    <PlanFormDialog v-if="creating" :org="org" kind="initiative" @close="creating = false" />
  </div>
</template>
