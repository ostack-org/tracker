<script setup lang="ts">
import { UiButton, UiField, UiModal } from '@/shared/ui';
import type { useSprintForm } from '@/application/boards/useSprintForm';

const props = defineProps<{ model: ReturnType<typeof useSprintForm>; included: number }>();
const m = props.model;
const name = m.sprint?.name; // kept while the dialog closes
</script>

<template>
  <UiModal
    :title="m.editing ? `Edit sprint: ${name}` : 'Start sprint'"
    size="sm"
    @close="m.close()"
  >
    <form id="start-sprint" class="space-y-4" @submit.prevent="m.save.mutate()">
      <p v-if="!m.editing" class="text-text">
        <b>{{ included }}</b> work items will be included in this sprint.
      </p>
      <UiField label="Sprint name" required
        ><input v-model="m.form.name" class="input" required
      /></UiField>
      <UiField v-if="!m.editing" label="Duration">
        <select v-model.number="m.form.weeks" class="input">
          <option v-for="w in [1, 2, 3, 4]" :key="w" :value="w">
            {{ w }} week{{ w > 1 ? 's' : '' }}
          </option>
        </select>
      </UiField>
      <UiField label="Sprint goal">
        <textarea v-model="m.form.goal" rows="3" class="input" />
      </UiField>
      <p v-if="m.save.error" class="error-text" role="alert">{{ m.save.error.message }}</p>
    </form>
    <template #footer="{ close }">
      <UiButton variant="subtle" @click="close">Cancel</UiButton>
      <UiButton type="submit" variant="primary" form="start-sprint" :disabled="m.save.isPending">{{
        m.editing ? 'Update' : 'Start'
      }}</UiButton>
    </template>
  </UiModal>
</template>
