import type { Person } from '@/shared/domain/person';

export interface DocGroup {
  id: string;
  name: string;
  position: number;
}
export interface DocSummary {
  id: string;
  group_id: string | null;
  title: string;
  position: number;
  updated_at: string;
  updated_by: Person | null;
}
export interface Doc extends DocSummary {
  space: string;
  body: string;
  version: number;
  created_at: string;
  created_by: Person | null;
}
export interface DocTree {
  groups: DocGroup[];
  documents: DocSummary[];
}
