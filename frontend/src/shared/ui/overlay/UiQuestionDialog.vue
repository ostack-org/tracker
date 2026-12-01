<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import UiButton from '../button/UiButton.vue';
import UiField from '../form/UiField.vue';
import { settleQuestion, type Question } from './dialogs';
import UiModal from './UiModal.vue';

const props = defineProps<{ question: Question }>();
const emit = defineEmits<{ dismiss: [] }>();
const text = ref(props.question.kind === 'text' ? (props.question.value ?? '') : '');
const body = ref<HTMLElement>();
const footer = ref<HTMLElement>();

function accept() {
  const q = props.question;
  settleQuestion();
  if (q.kind === 'confirm') q.answer(true);
  else q.answer(text.value);
}

// Focus moves into the dialog and back to where it was afterwards.
const before = document.activeElement as HTMLElement | null;
onMounted(async () => {
  // The dialog shows itself one tick after mounting.
  await nextTick();
  await nextTick();
  const q = props.question;
  if (q.kind === 'text') body.value?.querySelector('input')?.select();
  else {
    const buttons = footer.value?.querySelectorAll('button');
    buttons?.[q.danger ? 0 : 1]?.focus();
  }
});
onBeforeUnmount(() => before?.isConnected && before.focus());
</script>

<template>
  <UiModal :title="question.title" size="sm" @close="emit('dismiss')">
    <div ref="body">
      <form v-if="question.kind === 'text'" id="question" @submit.prevent="accept">
        <UiField :label="question.label"><input v-model="text" class="input" /></UiField>
      </form>
      <p v-else-if="question.message" class="text-sm text-subtle">{{ question.message }}</p>
    </div>
    <template #footer="{ close }">
      <div ref="footer" class="flex gap-2">
        <UiButton variant="subtle" @click="close">Cancel</UiButton>
        <UiButton v-if="question.kind === 'text'" variant="primary" type="submit" form="question">{{
          question.action
        }}</UiButton>
        <UiButton v-else :variant="question.danger ? 'danger' : 'primary'" @click="accept">{{
          question.action
        }}</UiButton>
      </div>
    </template>
  </UiModal>
</template>
