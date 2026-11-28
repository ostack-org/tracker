<script setup lang="ts">
// Work types, statuses and priorities share one list and row editor.
import { Plus } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { UiButton } from '@/shared/ui';
import { byLevel } from '@/domain/issues/hierarchy';
import type { ConfigKind } from '@/domain/issues/types';
import AddRowForm from './AddRowForm.vue';
import ConfigRow from './ConfigRow.vue';
import { useSettings } from './context';

const props = defineProps<{ kind: ConfigKind; title: string }>();
const { config, canWrite, space } = useSettings();
const rows = computed(
  () =>
    ({
      types: byLevel(config.data.value?.issue_types ?? []),
      statuses: config.data.value?.statuses ?? [],
      priorities: config.data.value?.priorities ?? [],
    })[props.kind],
);
/** The kind being added; its form stays while you look at another list. */
const adding = ref<ConfigKind | null>(null);
const renaming = ref('');
</script>

<template>
  <section>
    <div class="mb-1 flex items-center gap-2">
      <h2 class="text-base font-semibold text-text">{{ title }}</h2>
      <UiButton v-if="canWrite" variant="primary" size="sm" class="ml-auto" @click="adding = kind"
        ><Plus :size="14" /> Add</UiButton
      >
    </div>
    <p class="mb-3 text-sm text-subtle">
      <template v-if="kind === 'types'"
        >The kinds of work items. Level decides what can be a parent of what.</template
      >
      <template v-else-if="kind === 'statuses'"
        >New statuses join the default workflow and land on the boards of
        {{ space() ? 'this space' : 'every space' }}; adjust board columns in each board’s settings.
        A status in use can’t be deleted.</template
      >
      <template v-else>How urgent a work item is, from highest to lowest.</template>
    </p>

    <AddRowForm v-if="adding" :key="adding" :kind="adding" @close="adding = null" />

    <div class="overflow-hidden rounded-lg border border-border">
      <ConfigRow
        v-for="r in rows"
        :key="r.id"
        :kind="kind"
        :row="r"
        :renaming="renaming === r.id"
        @rename="renaming = r.id"
        @done="renaming = ''"
      />
    </div>
  </section>
</template>
