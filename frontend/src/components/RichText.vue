<script setup lang="ts">
// Markdown rich text: formats as you type (**bold**, # heading, - list, [ ] task,
// > quote, ``` code) and stores plain markdown, so agents read and write it as-is.
import { EditorContent, useEditor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { Placeholder } from '@tiptap/extensions'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Bold, Code, Heading2, Italic, Link2, List, ListChecks, ListOrdered, Quote, SquareCode, Strikethrough } from 'lucide-vue-next'
import { onBeforeUnmount, watch } from 'vue'

const props = withDefaults(defineProps<{ modelValue: string; editable?: boolean; placeholder?: string; autofocus?: boolean; variant?: 'inline' | 'field' | 'page' }>(), { editable: true, placeholder: '', variant: 'inline' })
const emit = defineEmits<{ 'update:modelValue': [value: string]; focus: []; blur: [] }>()

let last = props.modelValue
const editor = useEditor({
  content: props.modelValue,
  contentType: 'markdown',
  editable: props.editable,
  autofocus: props.autofocus ? 'end' : false,
  extensions: [
    StarterKit.configure({ link: { openOnClick: !props.editable, autolink: true, defaultProtocol: 'https' } }),
    TaskList, TaskItem.configure({ nested: true }),
    Placeholder.configure({ placeholder: () => props.placeholder }),
    Markdown.configure({ markedOptions: { gfm: true, breaks: true } }),
  ],
  editorProps: {
    attributes: { class: 'rich-text', 'aria-multiline': 'true', role: 'textbox' },
    handleKeyDown: (_view, e) => {
      // Esc and Ctrl+Enter just leave the editor; leaving is what saves.
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { editor.value?.commands.blur(); return true }
      return false
    },
  },
  onFocus: () => emit('focus'),
  onBlur: () => emit('blur'),
  onUpdate: ({ editor: ed }) => {
    last = ed.isEmpty ? '' : ed.getMarkdown().trimEnd()
    emit('update:modelValue', last)
  },
})

// Outside changes (cancel, reset after create, a refreshed item) replace the content.
watch(() => props.modelValue, (v) => {
  if (v !== last && editor.value) { last = v; editor.value.commands.setContent(v, { contentType: 'markdown', emitUpdate: false }) }
})
watch(() => props.editable, (v) => editor.value?.setEditable(v))
onBeforeUnmount(() => editor.value?.destroy())
defineExpose({ focus: () => editor.value?.commands.focus('start') })

function link() {
  const ed = editor.value
  if (!ed) return
  const prev = ed.getAttributes('link').href as string | undefined
  const url = window.prompt('Link URL', prev ?? 'https://')
  if (url === null) return
  if (!url.trim()) ed.chain().focus().extendMarkRange('link').unsetLink().run()
  else ed.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run()
}

const tools = [
  { icon: Bold, label: 'Bold (Ctrl+B)', active: 'bold', run: () => editor.value?.chain().focus().toggleBold().run() },
  { icon: Italic, label: 'Italic (Ctrl+I)', active: 'italic', run: () => editor.value?.chain().focus().toggleItalic().run() },
  { icon: Strikethrough, label: 'Strikethrough', active: 'strike', run: () => editor.value?.chain().focus().toggleStrike().run() },
  { icon: Code, label: 'Inline code', active: 'code', run: () => editor.value?.chain().focus().toggleCode().run() },
  { icon: Link2, label: 'Link', active: 'link', run: link },
  null,
  { icon: Heading2, label: 'Heading', active: 'heading', run: () => editor.value?.chain().focus().toggleHeading({ level: 2 }).run() },
  { icon: List, label: 'Bulleted list', active: 'bulletList', run: () => editor.value?.chain().focus().toggleBulletList().run() },
  { icon: ListOrdered, label: 'Numbered list', active: 'orderedList', run: () => editor.value?.chain().focus().toggleOrderedList().run() },
  { icon: ListChecks, label: 'Checklist', active: 'taskList', run: () => editor.value?.chain().focus().toggleTaskList().run() },
  { icon: Quote, label: 'Quote', active: 'blockquote', run: () => editor.value?.chain().focus().toggleBlockquote().run() },
  { icon: SquareCode, label: 'Code block', active: 'codeBlock', run: () => editor.value?.chain().focus().toggleCodeBlock().run() },
]
</script>

<template>
  <!-- Same box, padding and height whether idle or focused, so nothing moves when
       you click in. inline/field: the toolbar floats above the box (over the
       field's label) while focused. page: it stays pinned at the top. -->
  <div v-if="editable" class="group/rt relative">
    <div class="z-10 flex items-center gap-0.5" @mousedown.prevent
      :class="variant === 'page'
        ? 'sticky top-0 -mx-1 mb-2 flex-wrap border-b border-border bg-surface px-0.5 py-1.5'
        : 'pointer-events-none absolute right-0 bottom-full mb-1 rounded-lg border border-border bg-overlay p-0.5 opacity-0 shadow-sm transition group-focus-within/rt:pointer-events-auto group-focus-within/rt:opacity-100'">
      <template v-for="(t, n) in tools" :key="n">
        <span v-if="!t" class="mx-0.5 h-4 w-px bg-border" />
        <button v-else type="button" tabindex="-1" class="grid cursor-pointer place-items-center rounded-md text-subtle transition hover:bg-hover hover:text-text"
          :class="[variant === 'page' ? 'size-7' : 'size-6', editor?.isActive(t.active) && 'bg-selected text-text']" :title="t.label" :aria-label="t.label" :aria-pressed="!!editor?.isActive(t.active)" @click="t.run">
          <component :is="t.icon" :size="variant === 'page' ? 15 : 14" />
        </button>
      </template>
    </div>
    <EditorContent v-if="variant === 'page'" :editor="editor" class="rich-page min-h-[50vh] cursor-text" />
    <!-- inline: blends into the page until hovered; field: a bordered input like the rest of a form.
         Height and padding sit on the editable itself, so a click anywhere in the box types. -->
    <EditorContent v-else :editor="editor" class="max-h-[60vh] cursor-text overflow-y-auto rounded-md border transition-colors focus-within:border-focus focus-within:bg-input focus-within:ring-1 focus-within:ring-focus [&_.rich-text]:px-2 [&_.rich-text]:py-1.5"
      :class="variant === 'field' ? '[&_.rich-text]:min-h-[6.875rem] border-border-input bg-input hover:bg-[var(--input-hover)]' : '-mx-2 [&_.rich-text]:min-h-[3.875rem] border-transparent hover:bg-hover'" />
  </div>
  <EditorContent v-else :editor="editor" class="py-1.5" />
</template>
