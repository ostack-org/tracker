// @ts-check
// The workflow editor's screen state: the draft being drawn, what is
// selected on the diagram, and the edits the toolbar, canvas and panel make.
// The draft is plain data the domain functions change in place; `draft`
// announces each change.
import { computed, signal } from '@ostack/core/reactive/index.js';
import {
  connect,
  disconnect,
  freeName,
  moveStatus,
  openInto,
  placeStatuses,
  relayout,
  setOpenFromAny,
} from '@/domain/issues/workflowDiagram.js';
import { plain, removeStatus, unreachable } from '@/domain/issues/workflows.js';

/**
 * @typedef {import('@/domain/issues/workflows.js').Point} Point
 * @typedef {import('@/domain/issues/workflows.js').WorkflowDraft} WorkflowDraft
 * @typedef {{ kind: 'status', id: string } | { kind: 'transition', index: number } | null} WorkflowSelection
 * @typedef {ReturnType<typeof useWorkflowEditor>} WorkflowEditor
 */

/**
 * `nameOf` names a status by id, for transitions named after their target.
 * @param {WorkflowDraft} start
 * @param {(id: string) => string} nameOf
 */
export function useWorkflowEditor(start, nameOf) {
  const fresh = () => {
    const d = plain(start);
    placeStatuses(d);
    return d;
  };
  const state = signal(fresh(), { equals: () => false });
  /** Edits the draft in place and tells readers. @param {(d: WorkflowDraft) => void} change */
  const edit = (change) => {
    change(state.peek());
    state.set(state.peek());
  };
  // Positions filled in on opening are not a change of their own.
  const saved = signal(JSON.stringify(state.peek()));
  const dirty = computed(() => JSON.stringify(state()) !== saved());
  const selection = signal(/** @type {WorkflowSelection} */ (null));
  const lost = computed(() => unreachable(state()));

  /** @param {WorkflowSelection} s */
  const select = (s) => selection.set(s);
  /** @param {number} index */
  const selectTransition = (index) => select({ kind: 'transition', index });

  return {
    draft: state,
    edit,
    dirty,
    selection,
    lost,
    select,
    selectTransition,
    /** Throws the edits away. */
    discard() {
      state.set(fresh());
      saved.set(JSON.stringify(state.peek()));
      select(null);
    },
    /** Takes what was saved as the new starting point. */
    markSaved: () => saved.set(JSON.stringify(state.peek())),

    /** @param {string} id */
    addStatus(id) {
      if (state.peek().statuses.includes(id)) return;
      edit((d) => {
        d.statuses.push(id);
        placeStatuses(d);
      });
      select({ kind: 'status', id });
    },
    /** @param {string} id */
    removeStatus(id) {
      edit((d) => removeStatus(d, id));
      select(null);
    },
    /** @param {string} id @param {Point} to */
    moveStatus: (id, to) => edit((d) => moveStatus(d, id, to)),
    /** @param {string} id */
    setInitial: (id) => edit((d) => (d.initial_status = id)),
    /** @param {string} id */
    isOpenFromAny: (id) => openInto(state(), id).length > 0,
    /** @param {string} id @param {boolean} open */
    setOpenFromAny(id, open) {
      edit((d) => setOpenFromAny(d, id, nameOf(id), open));
      select({ kind: 'status', id });
    },
    arrange: () => edit(relayout),

    /** @param {string} from @param {string} to */
    connect(from, to) {
      /** @type {number} */
      let index = 0;
      edit((d) => (index = connect(d, from, to, nameOf(to))));
      selectTransition(index);
    },
    /**
     * Adds a move from one status, or from any when `from` is null, and selects it.
     * @param {string | null} from
     * @param {string} to
     */
    addTransition(from, to) {
      /** @type {number} */
      let index = 0;
      if (from !== null) edit((d) => (index = connect(d, from, to, nameOf(to))));
      else {
        edit((d) => {
          setOpenFromAny(d, to, nameOf(to), true);
          index = openInto(d, to)[0];
        });
      }
      selectTransition(index);
    },
    /** Removes one line of a transition, which goes when it has none left. @param {number} index @param {string} from */
    disconnect(index, from) {
      let removed = false;
      edit((d) => (removed = disconnect(d, index, from)));
      if (removed) select(null);
    },
    /** @param {number} index */
    removeTransition(index) {
      edit((d) => d.transitions.splice(index, 1));
      select(null);
    },
    /**
     * Names a transition after its new target when it still bore the old one's.
     * @param {number} index
     * @param {string} to
     */
    retarget(index, to) {
      const t = state.peek().transitions[index];
      // A transition's only source can't become its target.
      if (!t || (t.from.length === 1 && t.from[0] === to)) return;
      edit((d) => {
        const tr = d.transitions[index];
        const named = tr.name === nameOf(tr.to);
        tr.to = to;
        tr.from = tr.from.filter((f) => f !== to);
        if (named) tr.name = freeName(d, nameOf(to), tr.from, index);
      });
    },
  };
}
