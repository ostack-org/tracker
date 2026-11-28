// The workflow editor's screen state: the draft being drawn, what is
// selected on the diagram, and the edits the toolbar, canvas and panel make.
import { computed, reactive, ref } from 'vue';
import {
  connect,
  disconnect,
  freeName,
  moveStatus,
  openInto,
  placeStatuses,
  relayout,
  setOpenFromAny,
} from '@/domain/issues/workflowDiagram';
import {
  plain,
  removeStatus,
  unreachable,
  type Point,
  type WorkflowDraft,
} from '@/domain/issues/workflows';

export type WorkflowSelection =
  { kind: 'status'; id: string } | { kind: 'transition'; index: number } | null;

export type WorkflowEditor = ReturnType<typeof useWorkflowEditor>;

/** `nameOf` names a status by id, for transitions named after their target. */
export function useWorkflowEditor(start: WorkflowDraft, nameOf: (id: string) => string) {
  const fresh = () => {
    const d = plain(start);
    placeStatuses(d);
    return d;
  };
  const draft = reactive(fresh());
  // Positions filled in on opening are not a change of their own.
  const saved = ref(JSON.stringify(draft));
  const dirty = computed(() => JSON.stringify(draft) !== saved.value);
  const selection = ref<WorkflowSelection>(null);
  const lost = computed(() => unreachable(draft));

  const select = (s: WorkflowSelection) => (selection.value = s);
  const selectTransition = (index: number) => select({ kind: 'transition', index });

  return {
    draft,
    dirty,
    selection,
    lost,
    select,
    selectTransition,
    /** Throws the edits away. */
    discard() {
      Object.assign(draft, fresh());
      saved.value = JSON.stringify(draft);
      select(null);
    },
    /** Takes what was saved as the new starting point. */
    markSaved: () => (saved.value = JSON.stringify(draft)),

    addStatus(id: string) {
      if (draft.statuses.includes(id)) return;
      draft.statuses.push(id);
      placeStatuses(draft);
      select({ kind: 'status', id });
    },
    removeStatus(id: string) {
      removeStatus(draft, id);
      select(null);
    },
    moveStatus: (id: string, to: Point) => moveStatus(draft, id, to),
    setInitial: (id: string) => (draft.initial_status = id),
    isOpenFromAny: (id: string) => openInto(draft, id).length > 0,
    setOpenFromAny(id: string, open: boolean) {
      setOpenFromAny(draft, id, nameOf(id), open);
      select({ kind: 'status', id });
    },
    arrange: () => relayout(draft),

    connect: (from: string, to: string) => selectTransition(connect(draft, from, to, nameOf(to))),
    /** Adds a move from one status, or from any when `from` is null, and selects it. */
    addTransition(from: string | null, to: string) {
      if (from !== null) return selectTransition(connect(draft, from, to, nameOf(to)));
      setOpenFromAny(draft, to, nameOf(to), true);
      selectTransition(openInto(draft, to)[0]!);
    },
    /** Removes one line of a transition, which goes when it has none left. */
    disconnect(index: number, from: string) {
      if (disconnect(draft, index, from)) select(null);
    },
    removeTransition(index: number) {
      draft.transitions.splice(index, 1);
      select(null);
    },
    /** Names a transition after its new target when it still bore the old one's. */
    retarget(index: number, to: string) {
      const t = draft.transitions[index];
      // A transition's only source can't become its target.
      if (!t || (t.from.length === 1 && t.from[0] === to)) return;
      const named = t.name === nameOf(t.to);
      t.to = to;
      t.from = t.from.filter((f) => f !== to);
      if (named) t.name = freeName(draft, nameOf(to), t.from, index);
    },
  };
}
