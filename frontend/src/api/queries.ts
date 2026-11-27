// Query keys and fetchers shared across views.
import { useQuery } from '@tanstack/vue-query'
import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { get, post } from './client'
import type { Initiative, Project, ProjectItem, Update, Doc, DocTree, Backlog, Board, BoardSummary, Card, Cards, Comment, Criteria, HistoryEntry, Issue, IssueConfig, IssueSummary, Layout, Links, Member, SearchResult, Space, Transition } from './types'

export const org = (o: string) => `/v1/orgs/${o}`

export function useSpaces(o: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['spaces', toValue(o)]),
    queryFn: () => get<{ spaces: Space[] }>(`${org(toValue(o))}/spaces`).then((r) => r.spaces),
  })
}
export function useSpace(o: MaybeRefOrGetter<string>, key: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['space', toValue(o), toValue(key)]),
    queryFn: () => get<Space>(`${org(toValue(o))}/spaces/${toValue(key)}`),
    enabled: computed(() => !!toValue(key)),
  })
}
export function useBoards(o: MaybeRefOrGetter<string>, space?: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['boards', toValue(o), toValue(space) ?? '']),
    queryFn: () => get<{ boards: BoardSummary[] }>(`${org(toValue(o))}/boards${toValue(space) ? `?space=${toValue(space)}` : ''}`).then((r) => r.boards),
  })
}
export function useBoard(o: MaybeRefOrGetter<string>, id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['board', toValue(o), toValue(id)]),
    queryFn: () => get<Board>(`${org(toValue(o))}/boards/${toValue(id)}`),
  })
}
export function useCards(o: MaybeRefOrGetter<string>, id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['cards', toValue(o), toValue(id)]),
    queryFn: () => get<Cards>(`${org(toValue(o))}/boards/${toValue(id)}/cards`),
  })
}
export function useBacklog(o: MaybeRefOrGetter<string>, id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['backlog', toValue(o), toValue(id)]),
    queryFn: () => get<Backlog>(`${org(toValue(o))}/boards/${toValue(id)}/backlog`),
  })
}
export function useSpaceIssues(o: MaybeRefOrGetter<string>, key: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['issues', toValue(o), toValue(key)]),
    queryFn: () => get<{ issues: IssueSummary[] }>(`${org(toValue(o))}/spaces/${toValue(key)}/issues?limit=100`).then((r) => r.issues),
  })
}
export function useIssue(o: MaybeRefOrGetter<string>, key: MaybeRefOrGetter<string | null>) {
  const k = computed(() => toValue(key))
  return {
    issue: useQuery({ queryKey: computed(() => ['issue', toValue(o), k.value]), enabled: computed(() => !!k.value),
      queryFn: () => get<Issue>(`${org(toValue(o))}/issues/${k.value}`) }),
    transitions: useQuery({ queryKey: computed(() => ['transitions', toValue(o), k.value]), enabled: computed(() => !!k.value),
      queryFn: () => get<{ transitions: Transition[] }>(`${org(toValue(o))}/issues/${k.value}/transitions`).then((r) => r.transitions) }),
    comments: useQuery({ queryKey: computed(() => ['comments', toValue(o), k.value]), enabled: computed(() => !!k.value),
      queryFn: () => get<{ comments: Comment[] }>(`${org(toValue(o))}/issues/${k.value}/comments`).then((r) => r.comments) }),
    links: useQuery({ queryKey: computed(() => ['links', toValue(o), k.value]), enabled: computed(() => !!k.value),
      queryFn: () => get<Links>(`${org(toValue(o))}/issues/${k.value}/links`) }),
  }
}
export function useIssueConfig(o: MaybeRefOrGetter<string>, space: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['issue-config', toValue(o), toValue(space)]),
    queryFn: () => get<IssueConfig>(`${org(toValue(o))}/issue-config?space=${toValue(space)}`),
    staleTime: 300_000,
  })
}
/** What work items show: a space's layout, or the organization's template without one. */
export function useLayout(o: MaybeRefOrGetter<string>, space: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['layout', toValue(o), toValue(space)]),
    queryFn: () => get<Layout>(`${org(toValue(o))}/field-layout${toValue(space) ? `?space=${toValue(space)}` : ''}`),
    staleTime: 300_000,
  })
}
export function useMembers(o: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['members', toValue(o)]),
    queryFn: () => get<{ members: Member[] }>(`${org(toValue(o))}/members`).then((r) => r.members.filter((m) => m.is_active)),
    staleTime: 300_000,
  })
}
export function useHistory(o: MaybeRefOrGetter<string>, key: MaybeRefOrGetter<string | null>) {
  return useQuery({
    queryKey: computed(() => ['history', toValue(o), toValue(key)]),
    enabled: computed(() => !!toValue(key)),
    queryFn: () => get<{ history: HistoryEntry[] }>(`${org(toValue(o))}/issues/${toValue(key)}/history`).then((r) => r.history),
  })
}
/** Every issue matching the criteria, up to max, newest change first. */
export async function searchAll(o: string, criteria: Criteria, max = 500, order: 'updated' | 'rank' = 'updated'): Promise<Card[]> {
  const out: Card[] = []
  let cursor: string | null = ''
  while (cursor !== null && out.length < max) {
    const r: SearchResult = await post<SearchResult>(`${org(o)}/search`, { criteria, order, limit: 100, cursor: cursor || undefined })
    out.push(...r.issues)
    cursor = r.next
  }
  return out
}
export function useSearch(o: MaybeRefOrGetter<string>, criteria: MaybeRefOrGetter<Criteria>, max = 500) {
  return useQuery({
    queryKey: computed(() => ['issues', 'search', toValue(o), toValue(criteria), max]),
    queryFn: () => searchAll(toValue(o), toValue(criteria), max),
  })
}

export function useDocTree(o: MaybeRefOrGetter<string>, space: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['docs', toValue(o), toValue(space)]),
    queryFn: () => get<DocTree>(`${org(toValue(o))}/spaces/${toValue(space)}/documents`),
  })
}
export function useDoc(o: MaybeRefOrGetter<string>, space: MaybeRefOrGetter<string>, id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['doc', toValue(o), toValue(space), toValue(id)]),
    queryFn: () => get<Doc>(`${org(toValue(o))}/spaces/${toValue(space)}/documents/${toValue(id)}`),
    staleTime: Infinity, // the open editor owns it; refetching would fight the cursor
  })
}

export function useProjects(o: MaybeRefOrGetter<string>, initiative?: MaybeRefOrGetter<string | undefined>) {
  return useQuery({
    queryKey: computed(() => ['projects', toValue(o), toValue(initiative) ?? '']),
    queryFn: () => get<{ projects: Project[] }>(`${org(toValue(o))}/projects${toValue(initiative) ? `?initiative=${encodeURIComponent(toValue(initiative)!)}` : ''}`).then((r) => r.projects),
  })
}
export function useProject(o: MaybeRefOrGetter<string>, id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['project', toValue(o), toValue(id)]),
    queryFn: () => get<Project>(`${org(toValue(o))}/projects/${toValue(id)}`),
  })
}
export const fetchItems = (o: string, id: string) => get<{ items: ProjectItem[] }>(`${org(o)}/projects/${id}/items`).then((r) => r.items)
export function useProjectItems(o: MaybeRefOrGetter<string>, id: MaybeRefOrGetter<string | null>) {
  return useQuery({
    queryKey: computed(() => ['project-items', toValue(o), toValue(id)]),
    enabled: computed(() => !!toValue(id)),
    queryFn: () => fetchItems(toValue(o), toValue(id)!),
  })
}
export function useUpdates(o: MaybeRefOrGetter<string>, kind: 'projects' | 'initiatives', id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['updates', toValue(o), kind, toValue(id)]),
    queryFn: () => get<{ updates: Update[] }>(`${org(toValue(o))}/${kind}/${toValue(id)}/updates`).then((r) => r.updates),
  })
}
export function useInitiatives(o: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['initiatives', toValue(o)]),
    queryFn: () => get<{ initiatives: Initiative[] }>(`${org(toValue(o))}/initiatives`).then((r) => r.initiatives),
  })
}
export function useInitiative(o: MaybeRefOrGetter<string>, id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['initiative', toValue(o), toValue(id)]),
    queryFn: () => get<Initiative>(`${org(toValue(o))}/initiatives/${toValue(id)}`),
  })
}
