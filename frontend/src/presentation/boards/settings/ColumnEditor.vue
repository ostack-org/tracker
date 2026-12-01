<script setup lang="ts">
// One column: its name, statuses and WIP limits. Edits the draft it is given.
import { ArrowDown, ArrowUp, GripVertical, Trash2, X } from 'lucide-vue-next';
import { computed } from 'vue';
import { StatusColorMenu } from '@/presentation/issues';
import { UiButton } from '@/shared/ui';
import type { BoardSettingsModel } from '@/application/boards/useBoardSettings';
import { swap, type ColumnDraft } from '@/domain/boards/settingsDraft';
import AddStatusMenu from './AddStatusMenu.vue';

const props = defineProps<{ model: BoardSettingsModel; column: ColumnDraft; index: number }>();
const emit = defineEmits<{ grab: []; release: [] }>();
const c = computed(() => props.column);
const status = (id: string) => props.model.statuses.find((s) => s.id === id);
const move = (by: number) => swap(props.model.columns, props.index, props.index + by);
</script>

<template>
  <div class="flex w-56 shrink-0 flex-col rounded-lg bg-sunken p-2">
    <div class="flex items-center gap-1">
      <span
        class="cursor-grab text-subtlest"
        draggable="true"
        title="Drag to reorder"
        @dragstart="emit('grab')"
        @dragend="emit('release')"
        ><GripVertical :size="16"
      /></span>
      <input
        v-model="c.name"
        class="h-7 min-w-0 flex-1 rounded-md bg-transparent px-1 text-xs font-semibold uppercase tracking-wider text-subtle hover:bg-hover outline-none focus:bg-input"
        style="outline: none"
        :aria-label="`Column ${index + 1} name`"
      />
      <UiButton
        variant="subtle"
        icon
        compact
        :disabled="index === 0"
        aria-label="Move left"
        @click="move(-1)"
        ><ArrowUp :size="14" class="-rotate-90"
      /></UiButton>
      <UiButton
        variant="subtle"
        icon
        compact
        :disabled="index === model.columns.length - 1"
        aria-label="Move right"
        @click="move(1)"
        ><ArrowDown :size="14" class="-rotate-90"
      /></UiButton>
    </div>
    <div class="mt-2 flex min-h-12 flex-col gap-1">
      <div
        v-for="id in c.statuses"
        :key="id"
        class="group flex items-center gap-1 rounded-md bg-surface px-2 py-1.5"
      >
        <StatusColorMenu
          v-if="status(id)"
          :name="status(id)!.name"
          :category="status(id)!.category"
          :color="status(id)!.color"
          :disabled="!model.canColor(status(id)!)"
          @pick="(color) => model.recolor(status(id)!, color)"
        /><span v-else class="text-sm text-subtle">Unknown</span>
        <button
          type="button"
          class="ml-auto text-subtle opacity-0 group-hover:opacity-100"
          :aria-label="`Unmap ${status(id)?.name}`"
          @click="c.statuses = c.statuses.filter((s) => s !== id)"
        >
          <X :size="14" />
        </button>
      </div>
    </div>
    <AddStatusMenu :model="model" :column="c" />
    <div class="mt-2 grid grid-cols-2 gap-2 border-t border-border pt-2">
      <label class="text-xs text-subtlest"
        >Min<input
          v-model.number="c.wip_min"
          type="number"
          min="0"
          class="input mt-0.5 input-sm text-sm"
          placeholder="–"
      /></label>
      <label class="text-xs text-subtlest"
        >Max<input
          v-model.number="c.wip_max"
          type="number"
          min="0"
          class="input mt-0.5 input-sm text-sm"
          placeholder="–"
      /></label>
    </div>
    <UiButton
      variant="subtle"
      class="mt-2 justify-start text-sm text-subtle"
      :disabled="model.columns.length === 1"
      @click="model.columns.splice(index, 1)"
      ><Trash2 :size="14" /> Delete column</UiButton
    >
  </div>
</template>
