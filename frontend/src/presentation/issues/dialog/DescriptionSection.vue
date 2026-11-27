<script setup lang="ts">
import { RichText, UiSaveState, UiSectionToggle } from '@/shared/ui';
import { useDescriptionAutosave } from '@/application/issues/useDescriptionAutosave';
import { useDialog } from './context';

const { work, open } = useDialog();
const canEdit = work.canEdit;
const { description, state, focus, leave } = useDescriptionAutosave(work);
</script>

<template>
  <div class="mb-6">
    <UiSectionToggle
      :open="open.description"
      class="mb-1"
      @click="open.description = !open.description"
      >Description</UiSectionToggle
    >
    <template v-if="open.description">
      <RichText
        v-model="description"
        :editable="canEdit"
        :placeholder="
          canEdit ? 'Add a description… Type **bold**, # heading, - list or [ ] task' : 'None'
        "
        @focus="focus"
        @blur="leave"
      />
      <UiSaveState
        v-if="canEdit"
        :state="state"
        class="mt-1 h-4 text-xs"
        :class="state !== 'error' && 'text-subtlest'"
      >
        <template #error>Couldn’t save. Your text is still here; edit to retry.</template>
      </UiSaveState>
    </template>
  </div>
</template>
