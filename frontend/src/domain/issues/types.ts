import type { Person } from '@/shared/domain/person';
import type { Level } from '@/shared/domain/permission';
import type { PaletteColor } from '@/shared/domain/palette';
import type { PlanRef, Ref } from '@/shared/domain/reference';

export type Category = 'todo' | 'in_progress' | 'done';
export interface Status {
  id: string;
  name: string;
  category: Category;
  /** The status's own colour; without one it shows in its category's. */
  color?: PaletteColor | null;
}
export interface IssueSummary {
  key: string;
  title: string;
  type?: string;
  status?: string;
  status_category?: Category;
  status_color?: PaletteColor | null;
  priority?: string | null;
  assignee?: Person | null;
  updated_at?: string;
}

export interface Issue {
  id: string;
  key: string;
  space: string;
  title: string;
  description: string | null;
  type: { id: string; name: string; hierarchy_level: number };
  status: Status;
  priority: Ref | null;
  resolution: Ref | null;
  assignee: Person | null;
  reporter: Person | null;
  creator: Person | null;
  parent: IssueSummary | null;
  children: IssueSummary[];
  labels: string[];
  project: PlanRef | null;
  milestone: Ref | null;
  version: number;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  permission: Level;
  watchers: number;
  watching: boolean;
  fields: Record<string, FieldValue>;
}
export interface NewIssue {
  title: string;
  type: string;
  priority?: string;
  description?: string;
  parent?: string;
  assignee_id?: string;
  labels?: string[];
  fields?: Record<string, FieldValue>;
}

/** A work item as lists, boards and search results show it. */
export interface Card {
  id: string;
  key: string;
  title: string;
  type: string;
  hierarchy_level: number;
  status: Status;
  column_id: string | null;
  priority: string | null;
  priority_color: string | null;
  assignee: Person | null;
  parent: { key: string; title: string } | null;
  sprint_id: string | null;
  rank: string;
  version: number;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  labels?: string[];
  fields?: Record<string, FieldValue>;
}

/** A custom field value: text, number, yes/no, YYYY-MM-DD, user id, option id or option ids. */
export type FieldValue = string | number | boolean | string[] | null;
export type FieldType =
  'text' | 'number' | 'date' | 'checkbox' | 'select' | 'multi_select' | 'user' | 'url';
/** A choice on a select field, or a step on a number field's scale (value is the number it stands for). */
export interface FieldOption {
  id: string;
  name: string;
  color?: string;
  value?: number;
}
export interface Field {
  id: string;
  name: string;
  type: FieldType;
  description: string | null;
  options: FieldOption[];
  space_specific: boolean;
}
export interface LayoutItem {
  key: string;
  hidden: boolean;
  /** A new work item must fill it. */
  required?: boolean;
}
export interface Layout {
  items: LayoutItem[];
  custom: boolean;
  fields: Field[];
}

export interface Transition {
  id: string;
  name: string;
  to_status: Status;
  /** The move needs a comment saying why. */
  comment_required?: boolean;
}

export interface Comment {
  id: string;
  parent_id?: string;
  author: Person | null;
  /** The author's coding agent that wrote it, such as claude_code. */
  agent?: string;
  body: string;
  visibility?: { type: string; value: string };
  created_at: string;
  updated_at: string;
}

export interface Link {
  id: string;
  type: string;
  phrase: string;
  key: string;
  title: string;
  status: string;
  status_category: Category;
  status_color?: PaletteColor | null;
}
export interface RemoteLink {
  id: string;
  url: string;
  title: string;
}
export interface Links {
  links: Link[];
  remote_links: RemoteLink[];
}
export interface LinkType {
  id: string;
  name: string;
  outward: string;
  inward: string;
}

export interface IssueType {
  id: string;
  name: string;
  description: string | null;
  hierarchy_level: number;
  space_specific: boolean;
}
export interface StatusDef {
  id: string;
  name: string;
  description: string | null;
  category: Category;
  color: PaletteColor | null;
  space_specific: boolean;
}
export interface PriorityDef {
  id: string;
  name: string;
  color?: string;
  sort_order: number;
  space_specific: boolean;
}
export interface IssueConfig {
  issue_types: IssueType[];
  statuses: StatusDef[];
  priorities: PriorityDef[];
  fields: Field[];
}
/** The configurable lists of an organization or space. */
export type ConfigKind = 'types' | 'statuses' | 'priorities';

export interface Criteria {
  spaces?: string[];
  types?: string[];
  statuses?: string[];
  status_categories?: Category[];
  priorities?: string[];
  assignees?: string[];
  labels?: string[];
  text?: string;
}
export interface HistoryEntry {
  at: string;
  actor: Person | null;
  /** The actor's coding agent that made the edit, such as claude_code. */
  agent?: string;
  changes: { field: string; from?: string; to?: string }[];
}
export interface SearchResult {
  issues: Card[];
  next: string | null;
}
export type { Level, Person, PlanRef, Ref };
