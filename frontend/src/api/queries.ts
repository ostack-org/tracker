// Query keys and fetchers shared across views.
import { useQuery } from '@tanstack/vue-query'
import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { get, post } from './client'
import type { Backlog, Board, BoardSummary, Card, Cards, Comment, Criteria, HistoryEntry, Issue, IssueConfig, IssueSummary, Links, Member, SearchResult, Space, Transition } from './types'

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
