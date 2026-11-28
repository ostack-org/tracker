<script setup lang="ts">
// Asks for the comment a transition requires before it moves the item.
import { ref } from 'vue';
import { UiButton, UiField, UiModal } from '@/shared/ui';
import type { Transition } from '@/domain/issues/types';

defineProps<{ transition: Transition }>();
const emit = defineEmits<{ submit: [comment: string]; close: [] }>();
const comment = ref('');
const sent = ref(false);
function submit(close: () => void) {
  sent.value = true;
  emit('submit', comment.value.trim());
  close();
}
</script>

<template>
  <UiModal :title="transition.name" width="480px" @close="!sent && emit('close')">
    <template #default="{ close }">
      <form id="transition-comment" @submit.prevent="submit(close)">
        <UiField :label="`Moving to ${transition.to_status.name} needs a comment`" required>
          <textarea
            v-model="comment"
            class="input min-h-24 py-2"
            maxlength="10000"
            autofocus
            placeholder="What changed, or why"
          />
        </UiField>
      </form>
    </template>
    <template #footer="{ close }">
      <UiButton variant="subtle" @click="close">Cancel</UiButton>
      <UiButton
        variant="primary"
        type="submit"
        form="transition-comment"
        :disabled="!comment.trim()"
        >Move</UiButton
      >
    </template>
  </UiModal>
</template>
