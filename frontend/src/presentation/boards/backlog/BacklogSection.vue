<script setup lang="ts">
// A sprint, or the backlog itself.
import { Plus } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton } from '@/shared/ui';
import type { BacklogList } from '@/application/boards/useBacklogPlan';
import DropMarker from '../board/DropMarker.vue';
import BacklogRow from './BacklogRow.vue';
import { useBacklogContext } from './context';
import QuickAddForm from './QuickAddForm.vue';
import SectionHeader from './SectionHeader.vue';

const props = defineProps<{ list: BacklogList }>();
const ctx = useBacklogContext();
const { plan, drag, quick, collapsed } = ctx;
const canEdit = computed(() => plan.canEdit.value);
const filtering = computed(() => plan.filter.active);
const l = computed(() => props.list);
</script>

<template>
  <section
    class="rounded-lg bg-sunken p-2"
    @dragover="drag.move($event, l.id)"
    @dragleave="drag.leave"
    @drop.prevent="ctx.drop(l.id)"
  >
    <SectionHeader :list="l" />
    <div v-if="!collapsed[l.id]" class="mt-1">
      <div
        class="overflow-hidden rounded-md border border-border"
        :class="drag.over.value?.list === l.id && 'border-brand'"
      >
        <template v-for="c in l.cards" :key="c.id">
          <DropMarker v-if="drag.markerAt(l.id, l.cards, c.key)" class="rounded-none!" />
          <div
            :data-card="c.key"
            :draggable="canEdit"
            :class="drag.dragging.value === c.key && 'opacity-40'"
            @dragstart="drag.start($event, c.key, l.id)"
            @dragend="drag.end"
            @click="ctx.open(c.key)"
          >
            <BacklogRow
              :card="c"
              :org="ctx.org()"
              :can-edit="canEdit"
              @error="(m) => (plan.error.value = m)"
            />
          </div>
        </template>
        <DropMarker v-if="drag.markerAt(l.id, l.cards, null)" class="rounded-none!" />
        <div
          v-if="!l.cards.length"
          class="border-2 border-dashed border-border bg-surface px-3 py-5 text-center text-sm text-subtle"
        >
          <template v-if="filtering">No work items match your filters</template>
          <template v-else-if="l.sprint"
            >Plan your sprint: drag work items here from the backlog, or create new ones.</template
          >
          <template v-else>Your backlog is empty.</template>
        </div>
      </div>
      <QuickAddForm v-if="canEdit && quick.list === l.id" :list="l.id" />
      <UiButton
        v-else-if="canEdit"
        variant="subtle"
        class="mt-1 w-full justify-start"
        @click="quick.open(l.id)"
        ><Plus :size="16" /> Create</UiButton
      >
    </div>
  </section>
</template>
