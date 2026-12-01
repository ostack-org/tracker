<script setup lang="ts">
import { useRouter } from 'vue-router';
import { UiButton, UiField, UiModal } from '@/shared/ui';
import { useCreateSpace } from '@/application/spaces/useCreateSpace';

const props = defineProps<{ org: string }>();
const emit = defineEmits<{ close: [] }>();
const router = useRouter();
const { form, keyTouched, create } = useCreateSpace(
  () => props.org,
  (space) => {
    emit('close');
    router.push(`/${props.org}/spaces/${space.key}`);
  },
);
</script>

<template>
  <UiModal title="Create space" @close="emit('close')">
    <form id="new-space" class="space-y-4" @submit.prevent="create.mutate()">
      <UiField label="Name" required
        ><input v-model="form.name" class="input" required maxlength="80" autofocus
      /></UiField>
      <UiField label="Key" required>
        <input
          v-model="form.key"
          class="input uppercase"
          required
          pattern="[A-Za-z][A-Za-z0-9]{1,9}"
          maxlength="10"
          @input="keyTouched = true"
        />
        <span class="mt-1 block text-xs text-subtlest"
          >Prefixes work item keys, like {{ form.key || 'KEY' }}-1.</span
        >
      </UiField>
      <UiField label="Access">
        <select v-model="form.access" class="input">
          <option value="open">Open: anyone in the organization can view and edit</option>
          <option value="limited">Limited: anyone can view, members edit</option>
          <option value="private">Private: only members</option>
        </select>
      </UiField>
      <p v-if="create.error.value" class="error-text" role="alert">
        {{ create.error.value.message }}
      </p>
    </form>
    <template #footer="{ close }">
      <UiButton variant="subtle" @click="close">Cancel</UiButton>
      <UiButton type="submit" variant="primary" form="new-space" :disabled="create.isPending.value"
        >Create</UiButton
      >
    </template>
  </UiModal>
</template>
