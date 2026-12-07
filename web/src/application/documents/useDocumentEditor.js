// @ts-check
// One document being written. Saves run one after another, each with the version
// the previous returned, shortly after typing stops and when the page is left.
import { onCleanup, signal, watch } from '@ostack/core/reactive/index.js';
import { invalidate, setQueryData } from '@ostack/core/query/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { documentApi } from '@/infrastructure/api/documents/documentApi.js';
import { docKey, docTreeKey, useDoc } from './queries.js';

/** @typedef {import('@ostack/ui/feedback/ui-save-state.js').SaveState} SaveState */

/** @param {{ org: () => string, space: () => string, id: () => string, canEdit: () => boolean }} at */
export function useDocumentEditor(at) {
  const doc = useDoc(at.org, at.space, at.id);
  const treeKey = () => docTreeKey(at.org(), at.space());
  const key = () => docKey(at.org(), at.space(), at.id());
  /** @param {object} changes */
  const update = (changes) => documentApi.update(at.org(), at.space(), at.id(), changes);

  const title = signal('');
  const body = signal('');
  const loaded = signal(false);
  watch(
    doc.data,
    (d) => {
      if (d && !loaded.peek()) {
        title.set(d.title);
        body.set(d.body);
        loaded.set(true);
      }
    },
    { immediate: true },
  );

  const state = signal(/** @type {SaveState} */ (''));
  const error = signal('');
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  let queue = Promise.resolve();
  let sent = { title: '', body: '' };
  let version = 0;
  watch(
    doc.data,
    (d) => {
      if (d) {
        version = Math.max(version, d.version);
        if (!state.peek()) sent = { title: d.title, body: d.body };
      }
    },
    { immediate: true },
  );
  watch(
    () => [title(), body()],
    () => {
      if (!loaded.peek()) return;
      clearTimeout(timer);
      timer = setTimeout(save, 800);
      // The list shows the new title right away.
      setQueryData(
        treeKey(),
        (/** @type {import('@/domain/documents/types.js').DocTree | undefined} */ t) =>
          t && {
            ...t,
            documents: t.documents.map((d) => (d.id === at.id() ? { ...d, title: title.peek().trim() } : d)),
          },
      );
    },
  );
  function save() {
    clearTimeout(timer);
    if (!loaded.peek() || !at.canEdit()) return;
    const next = { title: title.peek().trim(), body: body.peek() };
    /** @type {Record<string, string>} */
    const changes = {};
    if (next.title !== sent.title) changes.title = next.title;
    if (next.body !== sent.body) changes.body = next.body;
    if (!Object.keys(changes).length) return;
    sent = next;
    state.set('saving');
    queue = queue.then(async () => {
      try {
        const d = await update({ version, ...changes });
        version = d.version;
        setQueryData(key(), d);
        if (sent === next) {
          state.set('saved');
          invalidate(treeKey());
        }
      } catch (e) {
        sent = { title: '', body: '\u0000' }; // forces the next save to resend both
        state.set('error');
        error.set(errorMessage(e));
        invalidate(key()); // picks up the current version
      }
    });
  }
  const flush = () => save();
  window.addEventListener('beforeunload', flush);
  onCleanup(() => {
    save();
    window.removeEventListener('beforeunload', flush);
  });

  /** @param {string | null} group */
  async function moveToGroup(group) {
    save();
    await queue;
    const d = await update({ group_id: group });
    version = d.version;
    setQueryData(key(), d);
    invalidate(treeKey());
  }
  async function remove() {
    clearTimeout(timer);
    loaded.set(false);
    await queue;
    await documentApi.remove(at.org(), at.space(), at.id());
    invalidate(treeKey());
  }
  return { doc, title, body, loaded, state, error, save, moveToGroup, remove };
}
