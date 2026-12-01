// The create form: space, work type, summary and the common fields.
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import { computed, ref, watch } from 'vue';
import { useMembers, useSession } from '@/application/identity';
import {
  isRequired,
  isShown,
  isParentLevel,
  splitLabels,
  visibleCustomFields,
  type FieldValue,
  type Issue,
} from '@/domain/issues';
import {
  announceWorkItemChange,
  createIssue,
  useIssueConfig,
  useLayout,
  useSearch,
} from '@/application/issues';
import { canEditSpace } from '@/domain/spaces';
import { useSpaces } from '@/application/spaces';
import { boardApi } from '@/infrastructure/api/boards/boardApi';
import { usePlacement } from './usePlacement';

export type CreateWorkItem = ReturnType<typeof useCreateWorkItem>;
export interface CreateContext {
  space: string;
  spaces?: string[];
  board?: string;
  sprint?: string;
}

const blank = () => ({
  title: '',
  description: '',
  type: 'Task',
  priority: 'Medium',
  parent: '',
  assignee: null as string | null,
  labels: '',
  fields: {} as Record<string, FieldValue>,
});

export function useCreateWorkItem(
  org: () => string,
  context: CreateContext,
  onCreated: (another: boolean) => void,
) {
  const qc = useQueryClient();
  const session = useSession();
  const allSpaces = useSpaces(org);
  const members = useMembers(org);
  const spaceOptions = computed(() =>
    (allSpaces.data.value ?? []).filter((s) =>
      context.spaces?.length ? context.spaces.includes(s.key) : canEditSpace(s),
    ),
  );
  const space = ref(context.space || context.spaces?.[0] || '');
  watch(
    spaceOptions,
    (o) => {
      if (!space.value && o[0]) space.value = o[0].key;
    },
    { immediate: true },
  );
  const config = useIssueConfig(org, space);

  const form = ref(blank());
  watch(
    () => config.data.value,
    (c) => {
      if (c && !c.issue_types.some((t) => t.name === form.value.type))
        form.value.type = c.issue_types.find((t) => t.hierarchy_level === 0)?.name ?? '';
    },
  );
  // The space's layout decides which optional fields the form offers.
  const layout = useLayout(org, space);
  const shown = (key: string) => isShown(layout.data.value, key);
  const customFields = computed(() => visibleCustomFields(layout.data.value));
  watch(space, () => {
    form.value.fields = {};
  });
  const level = computed(
    () =>
      config.data.value?.issue_types.find((t) => t.name === form.value.type)?.hierarchy_level ?? 0,
  );
  // Sub-tasks are quick steps of a parent and need no required fields.
  const required = (key: string) => level.value >= 0 && isRequired(layout.data.value, key);
  // Parents: epics for standard work, standard work for sub-tasks.
  const candidates = useSearch(
    org,
    () => ({ spaces: [space.value], status_categories: ['todo', 'in_progress'] }),
    300,
  );
  const parentOptions = computed(() =>
    (candidates.data.value ?? []).filter((c) => isParentLevel(c.hierarchy_level, level.value)),
  );
  const assignee = computed(
    () => members.data.value?.find((m) => m.id === form.value.assignee) ?? null,
  );

  const placement = usePlacement(
    org,
    () => space.value,
    context,
    () => ({ ...form.value, level: level.value }),
  );

  const another = ref(false);
  const created = ref<Issue | null>(null);
  const create = useMutation({
    mutationFn: async () => {
      const f = form.value;
      const issue = await createIssue(org(), space.value, {
        title: f.title.trim(),
        type: f.type,
        priority: f.priority || undefined,
        description: f.description.trim() || undefined,
        parent: f.parent || undefined,
        assignee_id: f.assignee ?? undefined,
        labels: splitLabels(f.labels),
        fields: Object.keys(f.fields).length ? f.fields : undefined,
      });
      const sprint = placement.targetSprint();
      if (sprint) await boardApi.moveToSprint(org(), sprint, [issue.key]);
      return issue;
    },
    onSuccess: (i) => {
      announceWorkItemChange(qc);
      qc.invalidateQueries({ queryKey: ['issue'] });
      if (another.value) {
        created.value = i;
        form.value = { ...blank(), type: form.value.type, parent: form.value.parent };
      }
      onCreated(another.value);
    },
  });
  return {
    session,
    space,
    spaceOptions,
    config,
    form,
    shown,
    required,
    customFields,
    level,
    parentOptions,
    assignee,
    placement,
    another,
    created,
    create,
  };
}
