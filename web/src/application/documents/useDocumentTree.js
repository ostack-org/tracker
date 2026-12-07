// @ts-check
// A space's documents and groups: filtering them, creating, renaming, removing
// and moving.
import { computed, signal } from '@ostack/core/reactive/index.js';
import { invalidate, setQueryData } from '@ostack/core/query/index.js';
import { canEditSpace } from '@/domain/spaces/index.js';
import { useSpace } from '@/application/spaces/index.js';
import { byPosition, documentDrop, groupDrop, matchTitle, shiftTarget } from '@/domain/documents/ordering.js';
import { documentApi } from '@/infrastructure/api/documents/documentApi.js';
import { docKey, docTreeKey, useDocTree } from './queries.js';

/**
 * @typedef {import('@/domain/documents/types.js').DocGroup} DocGroup
 * @typedef {import('@/domain/documents/types.js').DocTree} DocTree
 * @typedef {import('@/domain/documents/ordering.js').DragItem} DragItem
 * @typedef {ReturnType<typeof useDocumentTree>} DocumentTree
 */

/** @param {() => string} org @param {() => string} space */
export function useDocumentTree(org, space) {
  const spaceInfo = useSpace(org, space);
  const tree = useDocTree(org, space);
  const canEdit = computed(() => canEditSpace(spaceInfo.data()));
  const refresh = () => invalidate(docTreeKey(org(), space()));
  /** @param {(t: DocTree) => DocTree} change */
  const optimistic = (change) => setQueryData(docTreeKey(org(), space()), (/** @type {DocTree | undefined} */ t) => t && change(t));

  const query = signal('');
  const groups = computed(() => tree.data()?.groups ?? []);
  const docs = computed(() => (tree.data()?.documents ?? []).filter((d) => matchTitle(d, query())));
  /** @param {string | null} g */
  const inGroup = (g) => docs().filter((d) => d.group_id === g);
  const empty = computed(() => !!tree.data() && !tree.data()?.documents.length);
  const collapsed = signal(/** @type {Record<string, boolean>} */ ({}));
  /** @param {string} g @param {boolean} value */
  const collapse = (g, value) => collapsed.set({ ...collapsed.peek(), [g]: value });

  /** The document just created, so its editor can take the cursor. */
  const fresh = signal('');
  /** @param {string | null} [group] */
  async function createDocument(group = null) {
    const d = await documentApi.create(org(), space(), group);
    if (group) collapse(group, false);
    fresh.set(d.id);
    await refresh();
    invalidate(['space', org(), space()]);
    return d;
  }

  // Groups: created and renamed in place.
  const renaming = signal('');
  const name = signal('');
  /** @param {DocGroup} g */
  function startRename(g) {
    renaming.set(g.id);
    name.set(g.name);
  }
  async function createGroup() {
    const g = await documentApi.createGroup(org(), space(), 'New group');
    await refresh();
    startRename(g);
  }
  async function finishRename() {
    const id = renaming.peek();
    const n = name.peek().trim();
    renaming.set('');
    if (id && n && n !== groups.peek().find((g) => g.id === id)?.name) {
      await documentApi.updateGroup(org(), space(), id, { name: n });
      refresh();
    }
  }
  /** @param {string} id */
  async function removeGroup(id) {
    await documentApi.removeGroup(org(), space(), id);
    refresh();
  }

  /** @param {DragItem} item @param {string} target */
  async function move(item, target) {
    if (item.kind === 'doc') {
      const to = documentDrop(tree.data.peek()?.documents ?? [], item.id, target);
      if (!to) return;
      optimistic((t) => ({
        ...t,
        documents: byPosition(t.documents.map((d) => (d.id === item.id ? { ...d, ...to } : d))),
      }));
      if (to.group_id) collapse(to.group_id, false);
      await documentApi.update(org(), space(), item.id, to);
      invalidate(docKey(org(), space(), item.id));
    } else {
      const position = groupDrop(groups.peek(), item.id, target);
      if (position === null) return;
      optimistic((t) => ({
        ...t,
        groups: byPosition(t.groups.map((g) => (g.id === item.id ? { ...g, position } : g))),
      }));
      await documentApi.updateGroup(org(), space(), item.id, { position });
    }
    refresh();
  }

  /**
   * Moves a document or group one place up or down: the keyboard's way to drag.
   * @param {DragItem} item @param {-1 | 1} direction
   */
  async function shift(item, direction) {
    const target = shiftTarget(tree.data.peek()?.documents ?? [], groups.peek(), item, direction);
    if (!target) return false;
    await move(item, target);
    return true;
  }

  return {
    tree,
    shift,
    canEdit,
    query,
    groups,
    inGroup,
    empty,
    collapsed,
    collapse,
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
