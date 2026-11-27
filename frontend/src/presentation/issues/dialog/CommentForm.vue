<script setup lang="ts">
import { computed } from 'vue';
import { UiAvatar, UiButton } from '@/shared/ui';
import type { useActivity } from '@/application/issues/useActivity';
import { useDialog } from './context';

const props = defineProps<{ activity: ReturnType<typeof useActivity> }>();
const { work } = useDialog();
const { body, writing, submit } = props.activity;
const pending = computed(() => props.activity.add.isPending.value);
function cancel() {
  writing.value = false;
  body.value = '';
}
</script>

<template>
  <form class="mb-6 flex gap-3" @submit.prevent="submit">
    <UiAvatar :person="work.session.person" :size="32" />
    <div class="min-w-0 flex-1">
      <textarea
        v-if="writing"
        v-model="body"
        class="input min-h-24 field-sizing-content"
        placeholder="Add a comment…"
        autofocus
        @keydown.meta.enter="submit"
        @keydown.ctrl.enter="submit"
        @keydown.esc.prevent="writing = false"
      />
      <button v-else type="button" class="input text-left text-subtlest" @click="writing = true">
        Add a comment…
      </button>
      <div v-if="writing" class="mt-2 flex gap-2">
        <UiButton type="submit" variant="primary" :disabled="!body.trim() || pending"
          >Save</UiButton
        >
        <UiButton variant="subtle" @click="cancel">Cancel</UiButton>
      </div>
      <p v-else class="mt-1.5 text-xs text-subtlest"><b>Pro tip:</b> press Ctrl+Enter to save</p>
    </div>
  </form>
</template>
