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

const props = withDefaults(defineProps<{ modelValue: string; editable?: boolean; placeholder?: string; autofocus?: boolean }>(), { editable: true, placeholder: '' })
const emit = defineEmits<{ 'update:modelValue': [value: string]; escape: []; submit: [] }>()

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
      if (e.key === 'Escape') { emit('escape'); return true }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { emit('submit'); return true }
      return false
    },
  },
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
  <div v-if="editable" class="rich-editor rounded-md border border-border-input bg-input transition focus-within:border-focus focus-within:ring-1 focus-within:ring-focus">
    <div class="flex flex-wrap items-center gap-0.5 border-b border-border px-1.5 py-1" @mousedown.prevent>
      <template v-for="(t, n) in tools" :key="n">
        <span v-if="!t" class="mx-1 h-4 w-px bg-border" />
        <button v-else type="button" class="grid size-7 cursor-pointer place-items-center rounded-md text-subtle transition hover:bg-hover hover:text-text"
          :class="editor?.isActive(t.active) && 'bg-selected text-text'" :title="t.label" :aria-label="t.label" :aria-pressed="!!editor?.isActive(t.active)" @click="t.run">
          <component :is="t.icon" :size="15" />
        </button>
      </template>
    </div>
    <EditorContent :editor="editor" class="max-h-[60vh] min-h-32 overflow-y-auto px-3 py-2" />
  </div>
  <EditorContent v-else :editor="editor" />
</template>
