<script setup lang="ts">
// Create or edit a custom field.
import { computed, reactive, ref } from 'vue';
import { UiButton, UiField, UiModal } from '@/shared/ui';
import { addOption, type FieldDraft } from '@/domain/issues/fieldDraft';
import { fieldTypeNames, isChoice } from '@/domain/issues/fields';
import { customScaleError, optionsForScale, scaleOf } from '@/domain/issues/scales';
import ChoiceOptionsEditor from './ChoiceOptionsEditor.vue';
import { useSettings } from './context';
import ScaleEditor from './ScaleEditor.vue';

const props = defineProps<{ draft: FieldDraft }>();
const emit = defineEmits<{ close: [] }>();
const settings = useSettings();
const error = settings.error;
const draft = reactive(props.draft);
const choice = computed(() => isChoice(draft.type));
const newOption = ref('');
function takeOption() {
  addOption(draft, newOption.value);
  newOption.value = '';
}
const scale = ref(scaleOf(draft.options));
function pickScale(key: string) {
  scale.value = key;
  draft.options = optionsForScale(key, draft.options);
}
const scaleError = computed(() =>
  draft.type === 'number' && scale.value === 'custom' ? customScaleError(draft.options) : '',
);
async function save() {
  if (scaleError.value) return;
  if (choice.value) takeOption();
  if (await settings.saveField(draft)) emit('close');
}
</script>

<template>
  <UiModal :title="draft.id ? 'Edit field' : 'Add field'" width="520px" @close="emit('close')">
    <form id="field-form" class="space-y-4" @submit.prevent="save">
      <UiField label="Name"
        ><input
          v-model="draft.name"
          class="input"
          maxlength="60"
          autofocus
          placeholder="e.g. Story points"
      /></UiField>
      <UiField label="Type">
        <select v-model="draft.type" class="input" :disabled="!!draft.id">
          <option v-for="(l, v) in fieldTypeNames" :key="v" :value="v">{{ l }}</option>
        </select>
        <span v-if="draft.id" class="mt-1 block text-xs text-subtlest"
          >The type can’t change once a field exists.</span
        >
      </UiField>
      <UiField label="Description"
        ><input
          v-model="draft.description"
          class="input"
          maxlength="200"
          placeholder="Optional help text"
      /></UiField>
      <ChoiceOptionsEditor
        v-if="choice"
        v-model="newOption"
        :options="draft.options"
        :existing="!!draft.id"
        @add="takeOption"
      />
      <ScaleEditor
        v-if="draft.type === 'number'"
        :scale="scale"
        :options="draft.options"
        :existing="!!draft.id"
        :error="scaleError"
        @pick="pickScale"
      />
      <p v-if="error" class="text-sm text-danger" role="alert">{{ error }}</p>
    </form>
    <template #footer="{ close }">
      <UiButton variant="subtle" @click="close">Cancel</UiButton>
      <UiButton variant="primary" type="submit" form="field-form" :disabled="!draft.name.trim()">{{
        draft.id ? 'Save' : 'Add field'
      }}</UiButton>
    </template>
  </UiModal>
</template>
