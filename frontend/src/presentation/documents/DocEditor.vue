<script setup lang="ts">
// One document: title and markdown body, saved as you type. Keyed by id in
// DocsView, so switching documents flushes the pending save on unmount.
import { nextTick, ref, watch } from 'vue';
import { RichText, askToConfirm } from '@/shared/ui';
import { useDocumentEditor } from '@/application/documents/useDocumentEditor';
import type { DocGroup } from '@/domain/documents/types';
import DocMeta from './DocMeta.vue';

const props = defineProps<{
  org: string;
  space: string;
  id: string;
  canEdit: boolean;
  groups: DocGroup[];
  fresh?: boolean;
}>();
const emit = defineEmits<{ deleted: [] }>();
const model = useDocumentEditor({
  org: () => props.org,
  space: () => props.space,
  id: () => props.id,
  canEdit: () => props.canEdit,
});
const { doc, title, body, loaded, state, error, save } = model;

// A new document starts with the cursor in its title.
const titleEl = ref<HTMLTextAreaElement>();
const editor = ref<{ focus: () => void }>();
watch(
  loaded,
  async (l) => {
    if (l && props.fresh) {
      await nextTick();
      titleEl.value?.focus();
    }
  },
  { immediate: true },
);

async function remove() {
  const sure = await askToConfirm({
    title: `Delete “${title.value.trim() || 'Untitled'}”?`,
    message: "This can't be undone.",
    action: 'Delete',
    danger: true,
  });
  if (!sure) return;
  await model.remove();
  emit('deleted');
}
</script>

<template>
  <article class="mx-auto w-full max-w-[760px] px-10 pt-8 pb-24 max-sm:px-4">
    <p v-if="doc.isError.value" class="error-text" role="alert">{{ doc.error.value?.message }}</p>
    <template v-else-if="loaded">
      <DocMeta
        :doc="doc.data.value"
        :groups="groups"
        :can-edit="canEdit"
        :state="state"
        :error="error"
        @move="model.moveToGroup"
        @remove="remove"
      />
      <textarea
        ref="titleEl"
        v-model="title"
        rows="1"
        :readonly="!canEdit"
        maxlength="255"
        placeholder="Untitled"
        aria-label="Title"
        class="mb-3 field-sizing-content w-full resize-none bg-transparent text-[28px] leading-9 font-semibold tracking-tight text-text outline-none placeholder:text-subtlest"
        @keydown.enter.prevent="editor?.focus()"
        @blur="save"
      />
      <RichText
        ref="editor"
        v-model="body"
        variant="page"
        :editable="canEdit"
        :placeholder="
          canEdit
            ? 'Start writing… Type # for a heading, - for a list, [ ] for a checklist'
            : 'Empty'
        "
        @blur="save"
      />
    </template>
    <div v-else class="space-y-3">
      <div class="h-9 w-2/3 animate-pulse rounded-md bg-hover" />
      <div class="h-4 w-full animate-pulse rounded bg-hover" />
      <div class="h-4 w-5/6 animate-pulse rounded bg-hover" />
    </div>
  </article>
</template>
