<script setup lang="ts">
// Markdown rich text: formats as you type (**bold**, # heading, - list, [ ] task,
// > quote, ``` code) and stores plain markdown, so agents read and write it as-is.
import { EditorContent } from '@tiptap/vue-3';
import EditorToolbar from './EditorToolbar.vue';
import { useMarkdownEditor } from './useMarkdownEditor';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    editable?: boolean;
    placeholder?: string;
    autofocus?: boolean;
    variant?: 'inline' | 'field' | 'page';
  }>(),
  { editable: true, placeholder: '', variant: 'inline' },
);
const emit = defineEmits<{
  'update:modelValue': [value: string];
  focus: [];
  blur: [];
  submit: [];
  cancel: [];
}>();
const editor = useMarkdownEditor(props, {
  change: (v) => emit('update:modelValue', v),
  focus: () => emit('focus'),
  blur: () => emit('blur'),
  submit: () => emit('submit'),
  cancel: () => emit('cancel'),
});
defineExpose({ focus: () => editor.value?.commands.focus('start') });
</script>

<template>
  <!-- Same box, padding and height whether idle or focused, so nothing moves when you click in. -->
  <div v-if="editable" class="group/rt relative">
    <EditorToolbar :editor="editor" :pinned="variant === 'page'" />
    <EditorContent
      v-if="variant === 'page'"
      :editor="editor"
      class="rich-page min-h-[50vh] cursor-text"
    />
    <!-- inline: blends into the page until hovered; field: a bordered input like the rest of a form.
         Height and padding sit on the editable itself, so a click anywhere in the box types. -->
    <EditorContent
      v-else
      :editor="editor"
      class="max-h-[60vh] cursor-text overflow-y-auto rounded-md border transition-colors focus-within:bg-input [&_.rich-text]:px-2 [&_.rich-text]:py-1.5"
      :class="
        variant === 'field'
          ? '[&_.rich-text]:min-h-[6.875rem] border-border-input bg-input hover:bg-[var(--input-hover)]'
          : '-mx-2 [&_.rich-text]:min-h-[3.875rem] border-transparent hover:bg-hover'
      "
    />
  </div>
  <EditorContent v-else :editor="editor" class="py-1.5" />
</template>
