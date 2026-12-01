<script setup lang="ts">
// A group's name (renamed in place), count and actions. Dragging it reorders.
import { ChevronDown, ChevronRight, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-vue-next';
import { computed, nextTick, ref, watch } from 'vue';
import { UiButton, UiMenuItem, UiPopover, askToConfirm } from '@/shared/ui';
import type { DocGroup } from '@/domain/documents/types';
import { useDocs } from './context';

const props = defineProps<{ group: DocGroup; count: number }>();
const { model, drag, newDoc } = useDocs();
const { canEdit, collapsed, renaming, name, finishRename, startRename } = model;
const { over, start, enter, drop } = drag;
const editing = computed(() => renaming.value === props.group.id);
const input = ref<HTMLInputElement>();
watch(
  editing,
  async (on) => {
    if (on) {
      await nextTick();
      input.value?.select();
    }
  },
  { immediate: true },
);

async function remove() {
  const { id, name: title } = props.group;
  const n = model.inGroup(id).length;
  const sure = await askToConfirm({
    title: `Delete the group “${title}”?`,
    message: n ? `Its ${n} document${n > 1 ? 's' : ''} will be kept, without a group.` : undefined,
    action: 'Delete group',
    danger: true,
  });
  if (sure) model.removeGroup(id);
}
</script>

<template>
  <div
    class="group/g flex h-7 items-center gap-1 rounded-md pr-1 hover:bg-hover"
    :class="over === `group:${group.id}` && 'shadow-[inset_0_2px_0_var(--brand)]'"
    :draggable="canEdit && !editing"
    @dragstart="start($event, { kind: 'group', id: group.id })"
    @dragover="enter($event, `group:${group.id}`)"
    @drop.prevent.stop="drop"
  >
    <button
      type="button"
      class="flex min-w-0 flex-1 cursor-pointer items-center gap-1 pl-1 text-left text-xs font-semibold text-subtle"
      @click="collapsed[group.id] = !collapsed[group.id]"
    >
      <component
        :is="collapsed[group.id] ? ChevronRight : ChevronDown"
        :size="14"
        class="shrink-0"
      />
      <input
        v-if="editing"
        ref="input"
        v-model="name"
        class="input h-6 px-1 text-xs"
        maxlength="100"
        aria-label="Group name"
        @click.stop
        @keydown.enter.prevent="finishRename"
        @keydown.esc.prevent="renaming = ''"
        @blur="finishRename"
      />
      <span v-else class="truncate">{{ group.name }}</span>
      <span v-if="!editing" class="ml-1 font-normal text-subtlest">{{ count }}</span>
    </button>
    <template v-if="canEdit && !editing">
      <UiButton
        variant="subtle"
        icon
        class="size-6 opacity-0 group-hover/g:opacity-100 focus:opacity-100"
        :title="`New document in ${group.name}`"
        :aria-label="`New document in ${group.name}`"
        @click="newDoc(group.id)"
        ><Plus :size="14"
      /></UiButton>
      <UiPopover align="end" :width="180">
        <template #trigger
          ><UiButton
            variant="subtle"
            icon
            class="size-6 opacity-0 group-hover/g:opacity-100 focus:opacity-100"
            :aria-label="`${group.name} actions`"
            ><MoreHorizontal :size="14" /></UiButton
        ></template>
        <template #default="{ close }">
          <UiMenuItem
            @click="
              close();
              startRename(group);
            "
            ><Pencil :size="16" /> Rename</UiMenuItem
          >
          <UiMenuItem
            danger
            @click="
              close();
              remove();
            "
            ><Trash2 :size="16" /> Delete group</UiMenuItem
          >
        </template>
      </UiPopover>
    </template>
  </div>
</template>
