<script setup lang="ts">
// One work type, status or priority.
import { Pencil, Trash2 } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { UiButton, askToConfirm } from '@/shared/ui';
import { levelNames } from '@/domain/issues/hierarchy';
import { categoryLabels } from '@/domain/issues/status';
import type { ConfigKind, IssueType, PriorityDef, StatusDef } from '@/domain/issues/types';
import PriorityIcon from '../marks/PriorityIcon.vue';
import StatusColorMenu from '../marks/StatusColorMenu.vue';
import TypeIcon from '../marks/TypeIcon.vue';
import { useSettings } from './context';
import ScopeBadge from './ScopeBadge.vue';

const props = defineProps<{
  kind: ConfigKind;
  row: IssueType | StatusDef | PriorityDef;
  renaming: boolean;
}>();
const emit = defineEmits<{ rename: []; done: [] }>();
const { mine, updateRow, removeRow } = useSettings();
const level = computed(() =>
  'hierarchy_level' in props.row ? props.row.hierarchy_level : undefined,
);
const category = computed(() => ('category' in props.row ? props.row.category : undefined));
const statusColor = computed(() => ('category' in props.row ? props.row.color : null));

const name = ref('');
// Enter and the blur that follows must save once.
let open = false;
watch(
  () => props.renaming,
  (on) => {
    open = on;
    if (on) name.value = props.row.name;
  },
  { immediate: true },
);
function save() {
  if (!open) return;
  open = false;
  emit('done');
  if (name.value.trim()) updateRow(props.kind, props.row.id, { name: name.value.trim() });
}
async function remove() {
  const { id, name: title } = props.row;
  if (await askToConfirm({ title: `Delete “${title}”?`, action: 'Delete', danger: true }))
    removeRow(props.kind, id);
}
</script>

<template>
  <div class="flex min-h-11 items-center gap-3 border-b border-border px-3 py-1.5 last:border-0">
    <TypeIcon v-if="kind === 'types'" :type="row.name" />
    <PriorityIcon v-else-if="kind === 'priorities'" :priority="row.name" />
    <input
      v-if="renaming"
      v-model="name"
      class="input input-sm flex-1"
      autofocus
      :aria-label="`Rename ${row.name}`"
      @keydown.enter="save"
      @keydown.esc="
        open = false;
        emit('done');
      "
      @blur="save"
    />
    <template v-else>
      <StatusColorMenu
        v-if="kind === 'statuses' && category"
        :name="row.name"
        :category="category"
        :color="statusColor"
        :disabled="!mine(row)"
        @pick="(color) => updateRow('statuses', row.id, { color: color ?? '' })"
      />
      <span v-else class="text-sm text-text">{{ row.name }}</span>
      <span class="flex-1" />
    </template>
    <span v-if="kind === 'types' && level !== undefined" class="text-xs text-subtle">{{
      levelNames[level] ?? `Level ${level}`
    }}</span>
    <template v-if="kind === 'statuses' && category">
      <select
        v-if="mine(row)"
        class="input input-sm w-36 text-xs"
        :value="category"
        :aria-label="`${row.name} category`"
        @change="
          updateRow('statuses', row.id, { category: ($event.target as HTMLSelectElement).value })
        "
      >
        <option v-for="(l, v) in categoryLabels" :key="v" :value="v">{{ l }}</option>
      </select>
      <span v-else class="text-xs text-subtle">{{ categoryLabels[category] }}</span>
    </template>
    <ScopeBadge :own="row.space_specific" />
    <template v-if="mine(row) && !renaming">
      <UiButton
        variant="subtle"
        icon
        compact
        :aria-label="`Rename ${row.name}`"
        @click="emit('rename')"
        ><Pencil :size="14"
      /></UiButton>
      <UiButton variant="subtle" icon compact :aria-label="`Delete ${row.name}`" @click="remove"
        ><Trash2 :size="14"
      /></UiButton>
    </template>
  </div>
</template>
