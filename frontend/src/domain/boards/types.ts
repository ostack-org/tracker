import type { Card, Criteria, Status } from '@/domain/issues';
import type { Level } from '@/shared/domain/permission';

export type BoardType = 'kanban' | 'scrum' | 'list' | 'calendar' | 'timeline';

export interface Column {
  id: string;
  name: string;
  statuses: Status[];
  wip_min: number | null;
  wip_max: number | null;
}
export interface BoardSummary {
  id: string;
  name: string;
  type: BoardType;
  space: string;
}
export interface BoardSettings {
  card_fields: string[];
}
export interface Board extends BoardSummary {
  request: string | null;
  criteria: Criteria;
  columns: Column[];
  settings: BoardSettings;
  permission: Level;
}
export interface NewBoard {
  name: string;
  type: BoardType;
  space: string;
  request?: string;
}

export interface Sprint {
  id: string;
  board_id: string | null;
  name: string;
  goal: string | null;
  state: 'future' | 'active' | 'closed';
  start_at: string | null;
  end_at: string | null;
  done_count: number;
  issue_count: number;
}

export interface Cards {
  cards: Card[];
  sprint?: Sprint;
  truncated: boolean;
}
export interface Backlog {
  sprints: { sprint: Sprint; cards: Card[] }[];
  backlog: Card[];
  truncated: boolean;
}
