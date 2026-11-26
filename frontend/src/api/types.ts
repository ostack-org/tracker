// Shapes returned by the API (see backend/*/http.go).

export type Level = 'none' | 'view' | 'edit' | 'admin'
const order: Level[] = ['none', 'view', 'edit', 'admin']
/** Whether a permission reaches the needed level. */
export const atLeast = (have: Level | undefined, need: Level) => order.indexOf(have ?? 'none') >= order.indexOf(need)

export interface Person { id: string; display_name: string }
export interface Org { subdomain: string; name: string; role: string }
export interface Me { user: { id: string; email: string; display_name: string }; organizations: Org[] }

export interface Space {
  id?: string; key: string; name: string; description?: string; type?: string
  access?: string; lead: Person | null; permission: Level
}

export type Category = 'todo' | 'in_progress' | 'done'
export interface Status { id: string; name: string; category: Category }
export interface Ref { id: string; name: string; color?: string }
export interface IssueSummary {
  key: string; title: string; type?: string; status?: string; status_category?: Category
  priority?: string | null; assignee?: Person | null; updated_at?: string
}

export interface Issue {
  id: string; key: string; space: string; title: string; description: string | null
  type: { id: string; name: string; hierarchy_level: number }
  status: Status; priority: Ref | null; resolution: Ref | null
  assignee: Person | null; reporter: Person | null; creator: Person | null
  parent: IssueSummary | null; children: IssueSummary[]; labels: string[]
  start_date: string | null; due_date: string | null; version: number
  created_at: string; updated_at: string; resolved_at: string | null; permission: Level
  votes: number; voted: boolean; watchers: number; watching: boolean
}

export interface Transition { id: string; name: string; to_status: Status }

export interface Comment {
  id: string; parent_id?: string; author: Person | null; body: string
  visibility?: { type: string; value: string }; created_at: string; updated_at: string
}

export interface Link {
  id: string; type: string; phrase: string; key: string; title: string; status: string; status_category: Category
}
export interface RemoteLink { id: string; url: string; title: string }
export interface Links { links: Link[]; remote_links: RemoteLink[] }
export interface LinkType { id: string; name: string; outward: string; inward: string }

export interface IssueConfig {
  issue_types: { id: string; name: string; hierarchy_level: number }[]
  priorities: { id: string; name: string; color?: string }[]
}

export type BoardType = 'kanban' | 'scrum' | 'list' | 'calendar' | 'timeline'

export interface Criteria {
  spaces?: string[]; types?: string[]; statuses?: string[]; status_categories?: Category[]
  priorities?: string[]; assignees?: string[]; labels?: string[]; text?: string
}

export interface Column { id: string; name: string; statuses: Status[]; wip_min: number | null; wip_max: number | null }
export interface BoardSummary { id: string; name: string; type: BoardType; space: string }
export interface Board extends BoardSummary { request: string | null; criteria: Criteria; columns: Column[]; permission: Level }

export interface Card {
  id: string; key: string; title: string; type: string; hierarchy_level: number
  status: Status; column_id: string | null; priority: string | null; priority_color: string | null
  assignee: Person | null; parent: { key: string; title: string } | null; sprint_id: string | null
  start_date: string | null; due_date: string | null; rank: string; version: number
  created_at: string; updated_at: string; resolved_at: string | null
}

export interface Sprint {
  id: string; board_id: string | null; name: string; goal: string | null
  state: 'future' | 'active' | 'closed'; start_at: string | null; end_at: string | null
  done_count: number; issue_count: number
}

export interface Cards { cards: Card[]; sprint?: Sprint; truncated: boolean }
export interface Backlog { sprints: { sprint: Sprint; cards: Card[] }[]; backlog: Card[]; truncated: boolean }

export interface Member { id: string; kind: string; email: string; display_name: string; role: string; is_active: boolean }
export interface HistoryEntry {
  at: string; actor: Person | null
  changes: { field: string; from?: string; to?: string }[]
}
export interface SearchResult { issues: Card[]; next: string | null }
