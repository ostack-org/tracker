// A space's documents and groups: filtering them, creating, renaming, removing
// and moving.
import { useQueryClient } from '@tanstack/vue-query';
import { computed, ref } from 'vue';
import { canEditSpace } from '@/domain/spaces';
import { useSpace } from '@/application/spaces';
import {
  byPosition,
  documentDrop,
  groupDrop,
  matchTitle,
  type DragItem,
} from '@/domain/documents/ordering';
import type { DocGroup, DocTree } from '@/domain/documents/types';
import { documentApi } from '@/infrastructure/api/documents/documentApi';
import { useDocTree } from './queries';

export type DocumentTree = ReturnType<typeof useDocumentTree>;

export function useDocumentTree(org: () => string, space: () => string) {
  const qc = useQueryClient();
  const spaceInfo = useSpace(org, space);
  const tree = useDocTree(org, space);
  const canEdit = computed(() => canEditSpace(spaceInfo.data.value));
  const refresh = () => qc.invalidateQueries({ queryKey: ['docs', org(), space()] });
  const optimistic = (change: (t: DocTree) => DocTree) =>
    qc.setQueryData<DocTree>(['docs', org(), space()], (t) => t && change(t));

  const query = ref('');
  const groups = computed(() => tree.data.value?.groups ?? []);
  const docs = computed(() =>
    (tree.data.value?.documents ?? []).filter((d) => matchTitle(d, query.value)),
  );
  const inGroup = (g: string | null) => docs.value.filter((d) => d.group_id === g);
  const empty = computed(() => !!tree.data.value && !tree.data.value.documents.length);
  const collapsed = ref<Record<string, boolean>>({});

  /** The document just created, so its editor can take the cursor. */
  const fresh = ref('');
  async function createDocument(group: string | null = null) {
    const d = await documentApi.create(org(), space(), group);
    if (group) collapsed.value[group] = false;
    fresh.value = d.id;
    await refresh();
    qc.invalidateQueries({ queryKey: ['space', org(), space()] });
    return d;
  }

  // Groups: created and renamed in place.
  const renaming = ref(''),
    name = ref('');
  function startRename(g: DocGroup) {
    renaming.value = g.id;
    name.value = g.name;
  }
  async function createGroup() {
    const g = await documentApi.createGroup(org(), space(), 'New group');
    await refresh();
    startRename(g);
  }
  async function finishRename() {
    const id = renaming.value,
      n = name.value.trim();
    renaming.value = '';
    if (id && n && n !== groups.value.find((g) => g.id === id)?.name) {
      await documentApi.updateGroup(org(), space(), id, { name: n });
      refresh();
    }
  }
  async function removeGroup(id: string) {
    await documentApi.removeGroup(org(), space(), id);
    refresh();
  }

  async function move(item: DragItem, target: string) {
    if (item.kind === 'doc') {
      const to = documentDrop(tree.data.value?.documents ?? [], item.id, target);
      if (!to) return;
      optimistic((t) => ({
        ...t,
        documents: byPosition(t.documents.map((d) => (d.id === item.id ? { ...d, ...to } : d))),
      }));
      if (to.group_id) collapsed.value[to.group_id] = false;
      await documentApi.update(org(), space(), item.id, to);
      qc.invalidateQueries({ queryKey: ['doc', org(), space(), item.id] });
    } else {
      const position = groupDrop(groups.value, item.id, target);
      if (position === null) return;
      optimistic((t) => ({
        ...t,
        groups: byPosition(t.groups.map((g) => (g.id === item.id ? { ...g, position } : g))),
      }));
      await documentApi.updateGroup(org(), space(), item.id, { position });
    }
    refresh();
  }

  return {
    tree,
    canEdit,
    query,
    groups,
    inGroup,
    empty,
    collapsed,
    fresh,
    createDocument,
    renaming,
    name,
    startRename,
    createGroup,
    finishRename,
    removeGroup,
    move,
  };
}
