<script setup lang="ts">
// The create dialog: space, work type, summary and the common fields.
import { UiButton, UiField, UiModal, RichText } from '@/shared/ui';
import { useCreateWorkItem } from '@/application/boards/useCreateWorkItem';
import DetailFields from './DetailFields.vue';
import PlacementFields from './PlacementFields.vue';

const props = defineProps<{
  org: string;
  space: string;
  spaces?: string[];
  board?: string;
  sprint?: string;
}>();
const emit = defineEmits<{ close: [] }>();
const model = useCreateWorkItem(
  () => props.org,
  props,
  (another) => {
    if (!another) emit('close');
  },
);
const { form, another, created, create } = model;
const pending = create.isPending,
  error = create.error;
</script>

<template>
  <UiModal title="Create" width="720px" @close="emit('close')">
    <form id="create-issue" class="space-y-5" @submit.prevent="create.mutate()">
      <p class="text-sm text-subtle">
        Required fields are marked with an asterisk <span class="text-danger">*</span>
      </p>
      <p v-if="created" class="rounded-md bg-done-bg px-3 py-2 text-sm text-[var(--done-text)]">
        Created {{ created.key }}: {{ created.title }}
      </p>
      <PlacementFields :model="model" />
      <div class="border-t border-border" />
      <UiField label="Summary" required
        ><input v-model="form.title" class="input" required maxlength="255" autofocus
      /></UiField>
      <UiField label="Description" as="div"
        ><RichText
          v-model="form.description"
          variant="field"
          placeholder="Add a description… Type **bold**, # heading, - list or [ ] task"
      /></UiField>
      <DetailFields :org="org" :model="model" />
      <p v-if="error" class="text-sm text-danger">{{ error.message }}</p>
    </form>
    <template #footer="{ close }">
      <label class="mr-auto flex items-center gap-2 text-sm text-text"
        ><input v-model="another" type="checkbox" class="size-4 accent-[var(--brand)]" /> Create
        another</label
      >
      <UiButton variant="subtle" @click="close">Cancel</UiButton>
      <UiButton type="submit" variant="primary" form="create-issue" :disabled="pending"
        >Create</UiButton
      >
    </template>
  </UiModal>
</template>
