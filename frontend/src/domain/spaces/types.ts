import type { Person } from '@/shared/domain/person';
import type { Level } from '@/shared/domain/permission';

export interface Space {
  id?: string;
  key: string;
  name: string;
  description?: string;
  type?: string;
  access?: string;
  lead: Person | null;
  permission: Level;
  documents_tab?: boolean;
  archived_at?: string;
  /** The caller belongs to the space. */
  member?: boolean;
}
export interface NewSpace {
  name: string;
  key: string;
  access: string;
}
/** The fixed space roles, strongest first. */
export type SpaceRole = 'Administrator' | 'Member' | 'Viewer';
export interface SpaceMember {
  id: string;
  role: SpaceRole;
  user?: Person;
  group?: { id: string; name: string };
  is_space_lead?: boolean;
}
export interface Group {
  id: string;
  name: string;
  members?: number;
}
/** Changes to a space's settings; absent fields stay as they are. */
export interface SpaceChanges {
  name?: string;
  key?: string;
  description?: string;
  access?: string;
  lead_user_id?: string;
}
