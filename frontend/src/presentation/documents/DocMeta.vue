<script setup lang="ts">
// Above the title: group, last edit, save state and the document's actions.
import { Ellipsis, Folder, FolderMinus, Trash2 } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton, UiMenuItem, UiPopover, UiSaveState, type SaveState } from '@/shared/ui';
import { ago } from '@/shared/lib/format';
import type { Doc, DocGroup } from '@/domain/documents/types';

const props = defineProps<{
  doc: Doc | undefined;
  groups: DocGroup[];
  canEdit: boolean;
  state: SaveState;
  error: string;
}>();
const emit = defineEmits<{ move: [group: string | null]; remove: [] }>();
const groupName = computed(() => props.groups.find((g) => g.id === props.doc?.group_id)?.name);
</script>

<template>
  <div class="mb-2 flex h-6 items-center gap-2 text-xs text-subtlest">
    <span v-if="groupName" class="flex items-center gap-1"
      ><Folder :size="12" /> {{ groupName }}</span
    >
    <span v-if="groupName">·</span>
    <span v-if="doc"
      >Edited {{ ago(doc.updated_at)
      }}<template v-if="doc.updated_by"> by {{ doc.updated_by.display_name }}</template></span
    >
    <UiSaveState :state="state" class="ml-auto">
      <template #error><span :title="error">Couldn’t save. Keep typing to retry.</span></template>
    </UiSaveState>
    <UiPopover v-if="canEdit" align="end" :width="220">
      <template #trigger
        ><UiButton variant="subtle" icon compact class="-my-1" aria-label="Document actions"
          ><Ellipsis :size="16" /></UiButton
      ></template>
      <template #default="{ close }">
        <div class="menu-heading">Move to group</div>
        <UiMenuItem
          v-for="g in groups"
          :key="g.id"
          :selected="doc?.group_id === g.id"
          check
          @click="
            close();
            emit('move', g.id);
          "
        >
          <Folder :size="16" /> <span class="flex-1 truncate">{{ g.name }}</span>
        </UiMenuItem>
        <UiMenuItem
          v-if="doc?.group_id"
          @click="
            close();
            emit('move', null);
          "
          ><FolderMinus :size="16" /> No group</UiMenuItem
        >
        <p v-if="!groups.length" class="px-3 py-1.5 text-sm text-subtlest">No groups yet</p>
        <div class="my-1 border-t border-border" />
        <UiMenuItem
          danger
          @click="
            close();
            emit('remove');
          "
          ><Trash2 :size="16" /> Delete document</UiMenuItem
        >
      </template>
    </UiPopover>
  </div>
</template>
