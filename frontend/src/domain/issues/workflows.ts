// Workflows: the statuses work items move through, the transitions between
// them, and the rules on each transition.
import type { Category } from './types';

export interface Rule {
  type: string;
  field?: string;
  value?: string;
}
export interface Rules {
  conditions: Rule[];
  /** One passing condition is enough instead of all. */
  any_condition: boolean;
  validators: Rule[];
  actions: Rule[];
}
export interface WorkflowTransition extends Rules {
  /** Null for a transition not saved yet. */
  id: string | null;
  name: string;
  /** Empty: open from every status. */
  from: string[];
  to: string;
}
/** A place on the workflow diagram. */
export interface Point {
  x: number;
  y: number;
}
export interface WorkflowStatus {
  id: string;
  name: string;
  category: Category;
  /** Key of the space owning the status; null for organization-wide. */
  space: string | null;
  /** Where it sits on the diagram; absent until someone places it. */
  position?: Point;
}
export interface Workflow {
  id: string;
  name: string;
  /** Key of the owning space; null for organization-wide. */
  space: string | null;
  default: boolean;
  version: number;
  statuses: WorkflowStatus[];
  initial_status: string;
  transitions: WorkflowTransition[];
}
export interface WorkflowScheme {
  /** For work types not listed; null for the organization's default. */
  default: string | null;
  types: { type: string; workflow: string }[];
}
export interface WorkflowList {
  workflows: Workflow[];
  scheme?: WorkflowScheme;
}

/** What the editor changes; ids of statuses rather than their details. */
export interface WorkflowDraft {
  id?: string;
  version?: number;
  name: string;
  statuses: string[];
  initial_status: string;
  transitions: WorkflowTransition[];
  /** Where each status sits on the diagram. */
  layout: Record<string, Point>;
}

export type RuleStage = 'conditions' | 'validators' | 'actions';
export interface RuleKind {
  type: string;
  label: string;
  field?: boolean;
  value?: boolean;
}
/** The rules the server knows, by stage. */
export const ruleKinds: Record<RuleStage, RuleKind[]> = {
  conditions: [
    { type: 'assignee', label: 'Only the assignee' },
    { type: 'reporter', label: 'Only the reporter' },
    { type: 'space_admin', label: 'Only space admins' },
    { type: 'person', label: 'Only people, not coding agents' },
  ],
  validators: [
    { type: 'field_required', label: 'Field is filled in', field: true },
    { type: 'subtasks_done', label: 'Sub-tasks are done' },
    { type: 'comment_required', label: 'A comment is given' },
  ],
  actions: [
    { type: 'assign_actor', label: 'Assign to whoever moves it' },
    { type: 'unassign', label: 'Clear the assignee' },
    { type: 'add_label', label: 'Add a label', value: true },
  ],
};
export const stageNames: Record<RuleStage, string> = {
  conditions: 'Who can take it',
  validators: 'Before it moves',
  actions: 'After it moves',
};
export const stageHints: Record<RuleStage, string> = {
  conditions: 'Hide the transition from everyone else',
  validators: 'Check the work item before it moves',
  actions: 'Change the work item as it moves',
};
/** Built-in fields a validator can require; custom fields go by id. */
export const builtinFields = [
  { value: 'assignee', label: 'Assignee' },
  { value: 'priority', label: 'Priority' },
  { value: 'description', label: 'Description' },
  { value: 'labels', label: 'Labels' },
];

export const ruleKind = (stage: RuleStage, type: string) =>
  ruleKinds[stage].find((k) => k.type === type);

export function newRule(stage: RuleStage, type: string): Rule {
  const k = ruleKind(stage, type);
  return { type, ...(k?.field ? { field: 'assignee' } : {}), ...(k?.value ? { value: '' } : {}) };
}

export function newTransition(to: string, from: string[] = []): WorkflowTransition {
  return {
    id: null,
    name: '',
    from,
    to,
    conditions: [],
    any_condition: false,
    validators: [],
    actions: [],
  };
}

export function draftOf(w: Workflow): WorkflowDraft {
  const layout: Record<string, Point> = {};
  for (const s of w.statuses) if (s.position) layout[s.id] = { ...s.position };
  return {
    id: w.id,
    version: w.version,
    name: w.name,
    statuses: w.statuses.map((s) => s.id),
    initial_status: w.initial_status,
    transitions: plain(w.transitions),
    layout,
  };
}

/**
 * A deep copy holding nothing of the original. Workflows are plain JSON, and
 * this also copies the reactive proxies the screens hand in, which
 * structuredClone refuses.
 */
export const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** A new workflow: the given statuses, any of them reachable from any other. */
export function blankDraft(statuses: { id: string; name: string }[]): WorkflowDraft {
  return {
    name: '',
    statuses: statuses.map((s) => s.id),
    initial_status: statuses[0]?.id ?? '',
    transitions: statuses.map((s) => ({ ...newTransition(s.id), name: s.name })),
    layout: {},
  };
}

/** Drops a status and every transition that needs it. */
export function removeStatus(d: WorkflowDraft, id: string) {
  d.statuses = d.statuses.filter((s) => s !== id);
  d.transitions = d.transitions.flatMap((t) => {
    if (t.to === id) return [];
    const from = t.from.filter((f) => f !== id);
    // A transition left with no source would turn into one open from everywhere.
    return t.from.length > 0 && from.length === 0 ? [] : [{ ...t, from }];
  });
  if (d.initial_status === id) d.initial_status = d.statuses[0] ?? '';
  delete d.layout[id];
}

/** Statuses no path of transitions reaches from the initial one. */
export function unreachable(d: WorkflowDraft): string[] {
  const reached = new Set([d.initial_status]);
  const leaves = (t: WorkflowTransition, s: string) =>
    t.to !== s && (t.from.length === 0 || t.from.includes(s));
  for (let grew = true; grew;) {
    grew = false;
    for (const t of d.transitions) {
      if (!reached.has(t.to) && [...reached].some((s) => leaves(t, s))) {
        reached.add(t.to);
        grew = true;
      }
    }
  }
  return d.statuses.filter((s) => !reached.has(s));
}

/** The body the server takes for a create or save. */
export function workflowPayload(d: WorkflowDraft, space: string | undefined) {
  return {
    space,
    version: d.version,
    name: d.name.trim(),
    statuses: d.statuses,
    initial_status: d.initial_status,
    transitions: d.transitions.map((t) => ({ ...t, name: t.name.trim() })),
    layout: d.layout,
  };
}
