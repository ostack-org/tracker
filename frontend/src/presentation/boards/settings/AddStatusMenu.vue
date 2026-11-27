<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import { computed } from 'vue';
import { StatusPill } from '@/presentation/issues';
import { UiButton, UiMenuItem, UiPopover } from '@/shared/ui';
import type { BoardSettingsModel } from '@/application/boards/useBoardSettings';
import { mapStatus, type ColumnDraft } from '@/domain/boards/settingsDraft';

const props = defineProps<{ model: BoardSettingsModel; column: ColumnDraft }>();
const choices = computed(() =>
  props.model.statuses.filter((s) => !props.column.statuses.includes(s.id)),
);
const isUnmapped = (id: string) => props.model.unmapped.some((s) => s.id === id);
</script>

<template>
  <UiPopover :width="220">
    <template #trigger
      ><UiButton variant="subtle" class="mt-1 w-full justify-start text-sm"
        ><Plus :size="14" /> Add status</UiButton
      ></template
    >
    <template #default="{ close }">
      <UiMenuItem
        v-for="s in choices"
        :key="s.id"
        @click="
          close();
          mapStatus(model.columns, column, s.id);
        "
      >
        <StatusPill :name="s.name" :category="s.category" />
        <span v-if="!isUnmapped(s.id)" class="ml-auto text-xs text-subtlest">moves here</span>
      </UiMenuItem>
      <p
        v-if="model.statuses.length === column.statuses.length"
        class="px-3 py-1.5 text-sm text-subtlest"
      >
        All statuses are here
      </p>
    </template>
  </UiPopover>
</template>
