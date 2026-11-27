<script setup lang="ts">
// Create a project or an initiative.
import { useRouter } from 'vue-router';
import { UiButton, UiField, UiModal, UiPopover } from '@/shared/ui';
import { useCreatePlan } from '@/application/projects/useCreatePlan';
import AppearancePicker from './marks/AppearancePicker.vue';
import PlanIcon from './marks/PlanIcon.vue';
import PlanFormDetails from './PlanFormDetails.vue';

const props = defineProps<{ org: string; kind: 'project' | 'initiative'; initiative?: string }>();
const emit = defineEmits<{ close: [] }>();
const router = useRouter();
const model = useCreatePlan(
  () => props.org,
  props.kind,
  props.initiative,
  (path) => {
    router.push(path);
    emit('close');
  },
);
const { isProject, form, error, busy, submit } = model;
</script>

<template>
  <UiModal
    :title="isProject ? 'New project' : 'New initiative'"
    width="640px"
    @close="emit('close')"
  >
    <form id="plan-form" class="space-y-4" @submit.prevent="submit">
      <div class="flex items-end gap-2">
        <UiPopover :width="236">
          <template #trigger
            ><button
              type="button"
              class="btn btn-icon size-10! min-h-0!"
              aria-label="Icon and colour"
            >
              <PlanIcon :icon="form.icon" :color="form.color" :size="28" /></button
          ></template>
          <AppearancePicker
            :icon="form.icon"
            :color="form.color"
            @icon="(k) => (form.icon = k)"
            @color="(c) => (form.color = c)"
          />
        </UiPopover>
        <UiField label="Name" required class="flex-1"
          ><input v-model="form.name" class="input" required maxlength="100" autofocus
        /></UiField>
      </div>
      <UiField label="Summary"
        ><input
          v-model="form.summary"
          class="input"
          maxlength="255"
          placeholder="One line on what this is for"
      /></UiField>
      <PlanFormDetails :model="model" />
      <p v-if="error" class="text-sm text-danger" role="alert">{{ error }}</p>
    </form>
    <template #footer="{ close }">
      <UiButton variant="subtle" @click="close">Cancel</UiButton>
      <UiButton
        type="submit"
        variant="primary"
        form="plan-form"
        :disabled="busy || !form.name.trim()"
        >Create {{ kind }}</UiButton
      >
    </template>
  </UiModal>
</template>
