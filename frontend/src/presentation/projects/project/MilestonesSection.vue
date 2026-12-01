<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import { UiButton, UiSectionToggle, askToConfirm } from '@/shared/ui';
import { useMilestones } from '@/application/projects/useMilestones';
import type { PlanEditor } from '@/application/projects/usePlanEditor';
import type { Milestone } from '@/domain/projects/types';
import MilestoneEditRow from './MilestoneEditRow.vue';
import MilestoneRow from './MilestoneRow.vue';

const props = defineProps<{ milestones: Milestone[]; editor: PlanEditor; canWrite: boolean }>();
const open = defineModel<boolean>('open', { required: true });
const model = useMilestones(props.editor);
const { editing, edit } = model;
function start(m?: Milestone) {
  open.value = true;
  edit(m);
}
async function remove(m: Milestone) {
  if (
    await askToConfirm({
      title: `Delete the milestone “${m.name}”?`,
      message: 'Its work items stay in the project.',
      action: 'Delete',
      danger: true,
    })
  )
    model.remove(m.id);
}
</script>

<template>
  <section class="mb-6">
    <div class="mb-2 flex items-center gap-1">
      <UiSectionToggle :open="open" @click="open = !open">Milestones</UiSectionToggle>
      <UiButton
        v-if="canWrite"
        variant="subtle"
        size="sm"
        icon
        class="ml-auto w-6"
        aria-label="Add milestone"
        title="Add milestone"
        @click="start()"
        ><Plus :size="16"
      /></UiButton>
    </div>
    <div v-if="open" class="overflow-x-auto rounded-md border border-border">
      <table class="w-full min-w-[560px] border-collapse text-sm">
        <thead>
          <tr>
            <th class="table-head pl-3">Milestone</th>
            <th class="table-head w-40">Target date</th>
            <th class="table-head w-52">Progress</th>
            <th class="table-head w-20" />
          </tr>
        </thead>
        <tbody>
          <template v-for="m in milestones" :key="m.id">
            <MilestoneEditRow v-if="editing === m.id" :model="model" class="group hover:bg-hover" />
            <MilestoneRow
              v-else
              :milestone="m"
              :editable="canWrite"
              @edit="start(m)"
              @remove="remove(m)"
            />
          </template>
          <MilestoneEditRow v-if="editing === 'new'" :model="model" adding />
          <tr v-if="!milestones.length && editing !== 'new'" class="border-t border-border">
            <td colspan="4" class="px-3 py-4 text-center text-subtlest">
              No milestones. Break the project into checkpoints with target dates.
            </td>
          </tr>
        </tbody>
      </table>
      <button
        v-if="canWrite && editing !== 'new'"
        type="button"
        class="flex h-10 w-full items-center gap-2 border-t border-border px-3 text-sm text-subtle hover:bg-hover"
        @click="start()"
      >
        <Plus :size="16" /> Add milestone
      </button>
    </div>
  </section>
</template>
