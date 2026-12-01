<script setup lang="ts">
// Board settings for space admins: name, columns (statuses and WIP limits),
// the fields cards show, and deleting the board.
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { UiButton, UiModal, UiUnderlineTabs, type Tab, askToConfirm } from '@/shared/ui';
import { useBoardSettings, type SettingsTab } from '@/application/boards/useBoardSettings';
import type { Board } from '@/domain/boards/types';
import CardFieldsTab from './CardFieldsTab.vue';
import ColumnsTab from './ColumnsTab.vue';
import GeneralTab from './GeneralTab.vue';

const props = defineProps<{ org: string; board: Board }>();
const emit = defineEmits<{ close: [] }>();
const router = useRouter();
const model = useBoardSettings(
  () => props.org,
  () => props.board,
  {
    saved: () => emit('close'),
    removed: () => {
      router.replace(`/${props.org}/spaces/${props.board.space}/list`);
      emit('close');
    },
  },
);
async function remove() {
  if (
    await askToConfirm({
      title: `Delete the board “${props.board.name}”?`,
      message: 'Work items stay in the space.',
      action: 'Delete board',
      danger: true,
    })
  )
    model.remove();
}
const tabs = computed((): Tab<SettingsTab>[] => [
  { key: 'general', label: 'General' },
  ...(model.columned ? [{ key: 'columns' as const, label: 'Columns' }] : []),
  { key: 'cards', label: 'Card fields' },
]);
</script>

<template>
  <UiModal title="Board settings" size="lg" @close="emit('close')">
    <UiUnderlineTabs v-model="model.tab" :tabs="tabs" class="mb-4" />
    <GeneralTab v-if="model.tab === 'general'" v-model="model.name" @remove="remove" />
    <ColumnsTab v-else-if="model.tab === 'columns'" :model="model" />
    <CardFieldsTab v-else :fields="model.cardFields" :options="model.cardOptions" />
    <p v-if="model.error" class="mt-4 error-text" role="alert">{{ model.error }}</p>
    <template #footer="{ close }">
      <UiButton variant="subtle" @click="close">Cancel</UiButton>
      <UiButton variant="primary" :disabled="model.saving" @click="model.save()">{{
        model.saving ? 'Saving…' : 'Save'
      }}</UiButton>
    </template>
  </UiModal>
</template>
