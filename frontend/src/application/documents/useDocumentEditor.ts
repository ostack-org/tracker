// One document being written. Saves run one after another, each with the version
// the previous returned, shortly after typing stops and when the page is left.
import { useQueryClient } from '@tanstack/vue-query';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { errorMessage } from '@/shared/domain/errors';
import type { SaveState } from '@/shared/ui';
import type { DocTree } from '@/domain/documents/types';
import { documentApi } from '@/infrastructure/api/documents/documentApi';
import { useDoc } from './queries';

export function useDocumentEditor(at: {
  org: () => string;
  space: () => string;
  id: () => string;
  canEdit: () => boolean;
}) {
  const qc = useQueryClient();
  const doc = useDoc(at.org, at.space, at.id);
  const treeKey = computed(() => ['docs', at.org(), at.space()]);
  const docKey = () => ['doc', at.org(), at.space(), at.id()];
  const update = (changes: object) => documentApi.update(at.org(), at.space(), at.id(), changes);

  const title = ref(''),
    body = ref(''),
    loaded = ref(false);
  watch(
    () => doc.data.value,
    (d) => {
      if (d && !loaded.value) {
        title.value = d.title;
        body.value = d.body;
        loaded.value = true;
      }
    },
    { immediate: true },
  );

  const state = ref<SaveState>(''),
    error = ref('');
  let timer: ReturnType<typeof setTimeout> | undefined,
    queue = Promise.resolve();
  let sent = { title: '', body: '' },
    version = 0;
  watch(
    () => doc.data.value,
    (d) => {
      if (d) {
        version = Math.max(version, d.version);
        if (!state.value) sent = { title: d.title, body: d.body };
      }
    },
    { immediate: true },
  );
  watch([title, body], () => {
    if (!loaded.value) return;
    clearTimeout(timer);
    timer = setTimeout(save, 800);
    // The list shows the new title right away.
    qc.setQueryData<DocTree>(
      treeKey.value,
      (t) =>
        t && {
          ...t,
          documents: t.documents.map((d) =>
            d.id === at.id() ? { ...d, title: title.value.trim() } : d,
          ),
        },
    );
  });
  function save() {
    clearTimeout(timer);
    if (!loaded.value || !at.canEdit()) return;
    const next = { title: title.value.trim(), body: body.value };
    const changes: Record<string, string> = {};
    if (next.title !== sent.title) changes.title = next.title;
    if (next.body !== sent.body) changes.body = next.body;
    if (!Object.keys(changes).length) return;
    sent = next;
    state.value = 'saving';
    queue = queue.then(async () => {
      try {
        const d = await update({ version, ...changes });
        version = d.version;
        qc.setQueryData(docKey(), d);
        if (sent === next) {
          state.value = 'saved';
          qc.invalidateQueries({ queryKey: treeKey.value });
        }
      } catch (e) {
        sent = { title: '', body: '\u0000' }; // forces the next save to resend both
        state.value = 'error';
        error.value = errorMessage(e);
        qc.invalidateQueries({ queryKey: docKey() }); // picks up the current version
      }
    });
  }
  onBeforeUnmount(save);
  const flush = () => save();
  onMounted(() => window.addEventListener('beforeunload', flush));
  onBeforeUnmount(() => window.removeEventListener('beforeunload', flush));

  async function moveToGroup(group: string | null) {
    save();
    await queue;
    const d = await update({ group_id: group });
    version = d.version;
    qc.setQueryData(docKey(), d);
    qc.invalidateQueries({ queryKey: treeKey.value });
  }
  async function remove() {
    clearTimeout(timer);
    loaded.value = false;
    await queue;
    await documentApi.remove(at.org(), at.space(), at.id());
    qc.invalidateQueries({ queryKey: treeKey.value });
  }
  return { doc, title, body, loaded, state, error, save, moveToGroup, remove };
}
