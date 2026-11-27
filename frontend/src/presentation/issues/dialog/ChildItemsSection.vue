<script setup lang="ts">
// Subtasks or child work items.
import { Plus } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton, UiProgressBar, UiSectionToggle } from '@/shared/ui';
import ChildItemRow from './ChildItemRow.vue';
import ChildQuickAdd from './ChildQuickAdd.vue';
import { useDialog } from './context';

const { work, children, open, addChild } = useDialog();
const canEdit = computed(() => work.canEdit.value);
const items = computed(() => children.children.value);
const kind = computed(() => children.kind.value);
const canAdd = computed(() => canEdit.value && children.allowed.value);
const donePct = children.donePct;
</script>

<template>
  <div v-if="items.length || canAdd" class="mb-6">
    <div class="mb-2 flex items-center gap-1">
      <UiSectionToggle :open="open.children" @click="open.children = !open.children">{{
        kind.heading
      }}</UiSectionToggle>
      <UiButton
        v-if="canAdd"
        variant="subtle"
        size="sm"
        icon
        class="ml-auto w-6"
        :aria-label="`Add ${kind.noun}`"
        :title="`Add ${kind.noun}`"
        @click="addChild"
        ><Plus :size="16"
      /></UiButton>
    </div>
    <template v-if="open.children">
      <div v-if="items.length" class="mb-2 flex items-center gap-3">
        <UiProgressBar :done="donePct" />
        <span class="shrink-0 text-sm text-subtle">{{ donePct }}% Done</span>
      </div>
      <div class="overflow-x-auto rounded-md border border-border">
        <table v-if="items.length" class="w-full min-w-[560px] border-collapse text-sm">
          <thead>
            <tr>
              <th class="table-head pl-3">Work</th>
              <th class="table-head w-24">Priority</th>
              <th class="table-head w-40">Assignee</th>
              <th class="table-head w-36">Status</th>
            </tr>
          </thead>
          <tbody>
            <ChildItemRow v-for="c in items" :key="c.key" :child="c" />
          </tbody>
        </table>
        <ChildQuickAdd v-if="canAdd" :divided="items.length > 0" />
      </div>
    </template>
  </div>
</template>
