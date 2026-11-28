// A tiptap editor that reads and writes plain markdown.
import { useEditor } from '@tiptap/vue-3';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import { Placeholder } from '@tiptap/extensions';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { onBeforeUnmount, watch } from 'vue';

interface Options {
  modelValue: string;
  editable: boolean;
  placeholder: string;
  autofocus: boolean;
}
interface Events {
  change: (value: string) => void;
  focus: () => void;
  blur: () => void;
  /** Ctrl+Enter (or Cmd+Enter), as when posting a comment. */
  submit: () => void;
  /** Escape. */
  cancel: () => void;
}

export function useMarkdownEditor(props: Options, on: Events) {
  let last = props.modelValue;
  const editor = useEditor({
    content: props.modelValue,
    contentType: 'markdown',
    editable: props.editable,
    autofocus: props.autofocus ? 'end' : false,
    extensions: [
      StarterKit.configure({
        link: { openOnClick: !props.editable, autolink: true, defaultProtocol: 'https' },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: () => props.placeholder }),
      Markdown.configure({ markedOptions: { gfm: true, breaks: true } }),
    ],
    editorProps: {
      attributes: { class: 'rich-text', 'aria-multiline': 'true', role: 'textbox' },
      handleKeyDown: (_view, e) => {
        // Esc and Ctrl+Enter leave the editor, where leaving is what saves; a
        // form that saves on its own hears them as submit and cancel.
        const submit = e.key === 'Enter' && (e.metaKey || e.ctrlKey);
        if (submit || e.key === 'Escape') {
          if (submit) on.submit();
          else on.cancel();
          editor.value?.commands.blur();
          return true;
        }
        return false;
      },
    },
    onFocus: () => on.focus(),
    onBlur: () => on.blur(),
    onUpdate: ({ editor: ed }) => {
      last = ed.isEmpty ? '' : ed.getMarkdown().trimEnd();
      on.change(last);
    },
  });
  // Outside changes (cancel, reset after create, a refreshed item) replace the content.
  watch(
    () => props.modelValue,
    (v) => {
      if (v !== last && editor.value) {
        last = v;
        editor.value.commands.setContent(v, { contentType: 'markdown', emitUpdate: false });
      }
    },
  );
  watch(
    () => props.editable,
    (v) => editor.value?.setEditable(v),
  );
  onBeforeUnmount(() => editor.value?.destroy());
  return editor;
}
