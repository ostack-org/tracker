// @ts-check
// The create form: space, work type, summary and the common fields.
import { computed, effect, signal } from '@ostack/core/reactive/index.js';
import { mutation } from '@ostack/core/query/index.js';
import { useMembers, useSession } from '@/application/identity/index.js';
import { isParentLevel, isRequired, isShown, splitLabels, visibleCustomFields } from '@/domain/issues/index.js';
import { announceWorkItemChange, createIssue, useIssueConfig, useLayout, useSearch } from '@/application/issues/index.js';
import { invalidate } from '@ostack/core/query/index.js';
import { canEditSpace } from '@/domain/spaces/index.js';
import { useSpaces } from '@/application/spaces/index.js';
import { boardApi } from '@/infrastructure/api/boards/boardApi.js';
import { usePlacement } from './usePlacement.js';

/**
 * @typedef {ReturnType<typeof useCreateWorkItem>} CreateWorkItem
 * @typedef {{ space: string, spaces?: string[], board?: string, sprint?: string }} CreateContext
 */

const blank = () => ({
  title: '',
  description: '',
  type: 'Task',
  priority: 'Medium',
  parent: '',
  /** @type {string | null} */
  assignee: null,
  labels: '',
  /** @type {Record<string, import('@/domain/issues/types.js').FieldValue>} */
  fields: {},
});

/**
 * @param {() => string} org
 * @param {CreateContext} context
 * @param {(another: boolean) => void} onCreated
 */
export function useCreateWorkItem(org, context, onCreated) {
  const session = useSession();
  const allSpaces = useSpaces(org);
  const members = useMembers(org);
  const spaceOptions = computed(() =>
    (allSpaces.data() ?? []).filter((s) => (context.spaces?.length ? context.spaces.includes(s.key) : canEditSpace(s))),
  );
  const space = signal(context.space || context.spaces?.[0] || '');
  effect(() => {
    const o = spaceOptions();
    if (!space.peek() && o[0]) space.set(o[0].key);
  });
  const config = useIssueConfig(org, space);

  const form = signal(blank());
  /** Changes one field of the form. @param {Partial<ReturnType<typeof blank>>} changes */
  const set = (changes) => form.set({ ...form.peek(), ...changes });
  effect(() => {
    const c = config.data();
    if (c && !c.issue_types.some((t) => t.name === form.peek().type))
      set({ type: c.issue_types.find((t) => t.hierarchy_level === 0)?.name ?? '' });
  });
  // The space's layout decides which optional fields the form offers.
  const layout = useLayout(org, space);
  /** @param {string} key */
  const shown = (key) => isShown(layout.data(), key);
  const typeId = computed(() => config.data()?.issue_types.find((t) => t.name === form().type)?.id);
  // Only the fields the chosen type takes; values typed under another type stay behind.
  const customFields = computed(() => visibleCustomFields(layout.data(), typeId()));
  let firstSpace = true;
  effect(() => {
    space();
    if (firstSpace) return void (firstSpace = false);
    set({ fields: {} });
  });
  const level = computed(() => config.data()?.issue_types.find((t) => t.name === form().type)?.hierarchy_level ?? 0);
  // Sub-tasks are quick steps of a parent and need no required fields.
  /** @param {string} key */
  const required = (key) => level() >= 0 && isRequired(layout.data(), key);
  // Parents: epics for standard work, standard work for sub-tasks.
  const candidates = useSearch(org, () => ({ spaces: [space()], status_categories: ['todo', 'in_progress'] }), 300);
  const parentOptions = computed(() => (candidates.data() ?? []).filter((c) => isParentLevel(c.hierarchy_level, level())));
  const assignee = computed(() => members.data()?.find((m) => m.id === form().assignee) ?? null);

  const placement = usePlacement(org, () => space(), context, () => ({ ...form(), level: level() }));

  const another = signal(false);
  const created = signal(/** @type {import('@/domain/issues/types.js').Issue | null} */ (null));
  const create = mutation({
    fn: async () => {
      const f = form.peek();
      const fields = Object.fromEntries(
        Object.entries(f.fields).filter(([id]) => customFields.peek().some((cf) => cf.id === id)),
      );
      const issue = await createIssue(org(), space.peek(), {
        title: f.title.trim(),
        type: f.type,
        priority: f.priority || undefined,
        description: f.description.trim() || undefined,
        parent: f.parent || undefined,
        assignee_id: f.assignee ?? undefined,
        labels: splitLabels(f.labels),
        fields: Object.keys(fields).length ? fields : undefined,
      });
      const sprint = placement.targetSprint();
      if (sprint) await boardApi.moveToSprint(org(), sprint, [issue.key]);
      return issue;
    },
    onSuccess: (i) => {
      announceWorkItemChange();
      invalidate(['issue']);
      if (another.peek()) {
        created.set(i);
        form.set({ ...blank(), type: form.peek().type, parent: form.peek().parent });
      }
      onCreated(another.peek());
    },
  });
  return { session, space, spaceOptions, config, form, set, shown, required, customFields, level, parentOptions, assignee, placement, another, created, create };
}
