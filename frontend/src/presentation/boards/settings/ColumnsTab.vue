<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import { ref } from 'vue';
import { StatusPill } from '@/presentation/issues';
import { UiButton } from '@/shared/ui';
import type { BoardSettingsModel } from '@/application/boards/useBoardSettings';
import { MAX_COLUMNS, reorder } from '@/domain/boards/settingsDraft';
import ColumnEditor from './ColumnEditor.vue';

const props = defineProps<{ model: BoardSettingsModel }>();
const model = props.model;
// Drag a column's handle to reorder.
const dragging = ref<number | null>(null);
function dropOn(i: number) {
  const from = dragging.value;
  dragging.value = null;
  if (from !== null && from !== i) reorder(model.columns, from, i);
}
</script>

<template>
  <div>
    <p class="mb-3 text-sm text-subtle">
      Each status belongs to one column. Cards in an unmapped status don’t show on the board.
    </p>
    <div class="flex gap-3 overflow-x-auto pb-3">
      <ColumnEditor
        v-for="(c, i) in model.columns"
        :key="c.key"
        :model="model"
        :column="c"
        :index="i"
        :class="dragging === i && 'opacity-50'"
        @dragover.prevent
        @drop="dropOn(i)"
        @grab="dragging = i"
        @release="dragging = null"
      />
      <UiButton
        class="h-auto w-40 shrink-0 flex-col justify-center border-dashed"
        :disabled="model.columns.length >= MAX_COLUMNS"
        @click="model.addColumn()"
        ><Plus :size="18" /> Add column</UiButton
      >
    </div>
    <div v-if="model.unmapped.length" class="mt-2 rounded-lg bg-sunken p-3">
      <p class="mb-2 text-xs font-medium text-subtlest">Unmapped statuses</p>
      <div class="flex flex-wrap gap-1.5">
        <StatusPill
          v-for="s in model.unmapped"
          :key="s.id"
          :name="s.name"
          :category="s.category"
          :color="s.color"
        />
      </div>
    </div>
  </div>
</template>
