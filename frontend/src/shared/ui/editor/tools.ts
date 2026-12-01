// The formatting toolbar: each tool's button, state and command.
import type { Editor } from '@tiptap/vue-3';
import {
  Bold,
  Code,
  Heading2,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Quote,
  SquareCode,
  Strikethrough,
} from 'lucide-vue-next';
import type { Component } from 'vue';
import { askForText } from '../overlay/dialogs';

export interface Tool {
  icon: Component;
  label: string;
  active: string;
  run: (editor: Editor) => void;
}

async function link(ed: Editor) {
  const prev = ed.getAttributes('link').href as string | undefined;
  const url = await askForText({
    title: prev ? 'Edit link' : 'Add link',
    label: 'Link URL (leave empty to remove)',
    value: prev ?? 'https://',
    action: 'Save',
  });
  if (url === null) return;
  if (!url.trim()) ed.chain().focus().extendMarkRange('link').unsetLink().run();
  else ed.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
}

/** null draws a divider. */
export const tools: (Tool | null)[] = [
  {
    icon: Bold,
    label: 'Bold (Ctrl+B)',
    active: 'bold',
    run: (e) => e.chain().focus().toggleBold().run(),
  },
  {
    icon: Italic,
    label: 'Italic (Ctrl+I)',
    active: 'italic',
    run: (e) => e.chain().focus().toggleItalic().run(),
  },
  {
    icon: Strikethrough,
    label: 'Strikethrough',
    active: 'strike',
    run: (e) => e.chain().focus().toggleStrike().run(),
  },
  {
    icon: Code,
    label: 'Inline code',
    active: 'code',
    run: (e) => e.chain().focus().toggleCode().run(),
  },
  { icon: Link2, label: 'Link', active: 'link', run: link },
  null,
  {
    icon: Heading2,
    label: 'Heading',
    active: 'heading',
    run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    icon: List,
    label: 'Bulleted list',
    active: 'bulletList',
    run: (e) => e.chain().focus().toggleBulletList().run(),
  },
  {
    icon: ListOrdered,
    label: 'Numbered list',
    active: 'orderedList',
    run: (e) => e.chain().focus().toggleOrderedList().run(),
  },
  {
    icon: ListChecks,
    label: 'Checklist',
    active: 'taskList',
    run: (e) => e.chain().focus().toggleTaskList().run(),
  },
  {
    icon: Quote,
    label: 'Quote',
    active: 'blockquote',
    run: (e) => e.chain().focus().toggleBlockquote().run(),
  },
  {
    icon: SquareCode,
    label: 'Code block',
    active: 'codeBlock',
    run: (e) => e.chain().focus().toggleCodeBlock().run(),
  },
];
