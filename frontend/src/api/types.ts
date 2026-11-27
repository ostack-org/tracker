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
  access?: string; lead: Person | null; permission: Level; documents_tab?: boolean
}

export interface DocGroup { id: string; name: string; position: number }
export interface DocSummary { id: string; group_id: string | null; title: string; position: number; updated_at: string; updated_by: Person | null }
export interface Doc extends DocSummary { space: string; body: string; version: number; created_at: string; created_by: Person | null }
export interface DocTree { groups: DocGroup[]; documents: DocSummary[] }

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
  project: PlanRef | null; milestone: Ref | null
  start_date: string | null; due_date: string | null; version: number
  created_at: string; updated_at: string; resolved_at: string | null; permission: Level
  votes: number; voted: boolean; watchers: number; watching: boolean
  fields: Record<string, FieldValue>
}

/** A custom field value: text, number, yes/no, YYYY-MM-DD, user id, option id or option ids. */
export type FieldValue = string | number | boolean | string[] | null
export type FieldType = 'text' | 'number' | 'date' | 'checkbox' | 'select' | 'multi_select' | 'user' | 'url'
/** A choice on a select field, or a step on a number field's scale (value is the number it stands for). */
export interface FieldOption { id: string; name: string; color?: string; value?: number }
export interface Field { id: string; name: string; type: FieldType; description: string | null; options: FieldOption[]; space_specific: boolean }
/** Built-in fields a layout orders; anything else is a custom field id. */
export const layoutKeys = { priority: 'Priority', parent: 'Parent', labels: 'Labels', start_date: 'Start date', due_date: 'Due date', reporter: 'Reporter' } as const
export interface LayoutItem { key: string; hidden: boolean }
export interface Layout { items: LayoutItem[]; custom: boolean; fields: Field[] }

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
  issue_types: { id: string; name: string; description: string | null; hierarchy_level: number; space_specific: boolean }[]
  statuses: { id: string; name: string; description: string | null; category: Category; space_specific: boolean }[]
  priorities: { id: string; name: string; color?: string; sort_order: number; space_specific: boolean }[]
  fields: Field[]
}

export type BoardType = 'kanban' | 'scrum' | 'list' | 'calendar' | 'timeline'

export interface Criteria {
  spaces?: string[]; types?: string[]; statuses?: string[]; status_categories?: Category[]
  priorities?: string[]; assignees?: string[]; labels?: string[]; text?: string
}

export interface Column { id: string; name: string; statuses: Status[]; wip_min: number | null; wip_max: number | null }
export interface BoardSummary { id: string; name: string; type: BoardType; space: string }
export interface BoardSettings { card_fields: string[] }
export interface Board extends BoardSummary { request: string | null; criteria: Criteria; columns: Column[]; settings: BoardSettings; permission: Level }

export interface Card {
  id: string; key: string; title: string; type: string; hierarchy_level: number
  status: Status; column_id: string | null; priority: string | null; priority_color: string | null
  assignee: Person | null; parent: { key: string; title: string } | null; sprint_id: string | null
  start_date: string | null; due_date: string | null; rank: string; version: number
  created_at: string; updated_at: string; resolved_at: string | null
  labels?: string[]; fields?: Record<string, FieldValue>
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

// Projects and initiatives live above spaces.
export type ProjectStatus = 'backlog' | 'planned' | 'in_progress' | 'paused' | 'completed' | 'canceled'
export type InitiativeStatus = 'planned' | 'active' | 'completed'
export type Health = 'on_track' | 'at_risk' | 'off_track'
export interface PlanRef { id: string; name: string; color: string; icon: string }
export interface Progress { total: number; started: number; done: number }
export interface Milestone { id: string; name: string; description: string | null; target_date: string | null; progress: Progress }
export interface Update { id: string; health: Health; body: string; author: Person | null; created_at: string; can_delete: boolean }
export interface Project {
  id: string; name: string; summary: string | null; description: string | null; color: string; icon: string
  status: ProjectStatus; priority: number; lead: Person | null; start_date: string | null; target_date: string | null
  health: Health | null; progress: Progress; initiatives: PlanRef[]; milestones: Milestone[]
  created_at: string; updated_at: string; completed_at: string | null; can_delete: boolean
  members?: Person[]; spaces?: { key: string; name: string }[]; latest_update?: Update
}
export interface ProjectItem {
  id: string; key: string; space: string; title: string; type: string; hierarchy_level: number
  status: Status; priority: string | null; assignee: Person | null; parent_id: string | null
  milestone_id: string | null; start_date: string | null; due_date: string | null
}
export interface Initiative {
  id: string; name: string; summary: string | null; description: string | null; color: string; icon: string
  status: InitiativeStatus; owner: Person | null; target_date: string | null; health: Health | null
  project_count: number; progress: Progress; created_at: string; updated_at: string; can_delete: boolean
  projects?: Project[]; latest_update?: Update
}
