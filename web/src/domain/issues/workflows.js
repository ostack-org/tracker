// @ts-check
// Workflows: the statuses work items move through, the transitions between
// them, and the rules on each transition.
/**
 * @typedef {import('./types.js').Category} Category
 * @typedef {{ type: string, field?: string, value?: string }} Rule
 *
 * @typedef {object} Rules
 * @property {Rule[]} conditions
 * @property {boolean} any_condition one passing condition is enough instead of all
 * @property {Rule[]} validators
 * @property {Rule[]} actions
 *
 * @typedef {object} TransitionPath
 * @property {string | null} id null for a transition not saved yet
 * @property {string} name
 * @property {string[]} from empty: open from every status
 * @property {string} to
 * @typedef {Rules & TransitionPath} WorkflowTransition
 *
 * A place on the workflow diagram.
 * @typedef {{ x: number, y: number }} Point
 *
 * @typedef {object} WorkflowStatus
 * @property {string} id
 * @property {string} name
 * @property {Category} category
 * @property {string | null} space key of the space owning the status; null for organization-wide
 * @property {Point} [position] where it sits on the diagram; absent until someone places it
 *
 * @typedef {object} Workflow
 * @property {string} id
 * @property {string} name
 * @property {string | null} space key of the owning space; null for organization-wide
 * @property {boolean} default
 * @property {number} version
 * @property {WorkflowStatus[]} statuses
 * @property {string} initial_status
 * @property {WorkflowTransition[]} transitions
 *
 * @typedef {object} WorkflowScheme
 * @property {string | null} default for work types not listed; null for the organization's default
 * @property {{ type: string, workflow: string }[]} types
 *
 * @typedef {{ workflows: Workflow[], scheme?: WorkflowScheme }} WorkflowList
 *
 * What the editor changes; ids of statuses rather than their details.
 * @typedef {object} WorkflowDraft
 * @property {string} [id]
 * @property {number} [version]
 * @property {string} name
 * @property {string[]} statuses
 * @property {string} initial_status
 * @property {WorkflowTransition[]} transitions
 * @property {Record<string, Point>} layout where each status sits on the diagram
 *
 * @typedef {'conditions' | 'validators' | 'actions'} RuleStage
 * @typedef {{ type: string, label: string, field?: boolean, value?: boolean }} RuleKind
 */

/** The rules the server knows, by stage. @type {Record<RuleStage, RuleKind[]>} */
export const ruleKinds = {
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
/** @type {Record<RuleStage, string>} */
export const stageNames = {
  conditions: 'Who can take it',
  validators: 'Before it moves',
  actions: 'After it moves',
};
/** @type {Record<RuleStage, string>} */
export const stageHints = {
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

/**
 * @param {RuleStage} stage
 * @param {string} type
 */
export const ruleKind = (stage, type) => ruleKinds[stage].find((k) => k.type === type);

/**
 * @param {RuleStage} stage
 * @param {string} type
 * @returns {Rule}
 */
export function newRule(stage, type) {
  const k = ruleKind(stage, type);
  return { type, ...(k?.field ? { field: 'assignee' } : {}), ...(k?.value ? { value: '' } : {}) };
}

/**
 * @param {string} to
 * @param {string[]} [from]
 * @returns {WorkflowTransition}
 */
export function newTransition(to, from = []) {
  return { id: null, name: '', from, to, conditions: [], any_condition: false, validators: [], actions: [] };
}

/**
 * @param {Workflow} w
 * @returns {WorkflowDraft}
 */
export function draftOf(w) {
  /** @type {Record<string, Point>} */
  const layout = {};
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
 * A deep copy holding nothing of the original. Workflows are plain JSON.
 * @template T
 * @param {T} v
 * @returns {T}
 */
export const plain = (v) => JSON.parse(JSON.stringify(v));

/**
 * A new workflow: the given statuses, any of them reachable from any other.
 * @param {{ id: string, name: string }[]} statuses
 * @returns {WorkflowDraft}
 */
export function blankDraft(statuses) {
  return {
    name: '',
    statuses: statuses.map((s) => s.id),
    initial_status: statuses[0]?.id ?? '',
    transitions: statuses.map((s) => ({ ...newTransition(s.id), name: s.name })),
    layout: {},
  };
}

/**
 * Drops a status and every transition that needs it.
 * @param {WorkflowDraft} d
 * @param {string} id
 */
export function removeStatus(d, id) {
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

/**
 * Statuses no path of transitions reaches from the initial one.
 * @param {WorkflowDraft} d
 * @returns {string[]}
 */
export function unreachable(d) {
  const reached = new Set([d.initial_status]);
  const leaves = (/** @type {WorkflowTransition} */ t, /** @type {string} */ s) =>
    t.to !== s && (t.from.length === 0 || t.from.includes(s));
  for (let grew = true; grew; ) {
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

/**
 * The body the server takes for a create or save.
 * @param {WorkflowDraft} d
 * @param {string | undefined} space
 */
export function workflowPayload(d, space) {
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
