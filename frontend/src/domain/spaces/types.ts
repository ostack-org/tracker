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
}
export interface NewSpace {
  name: string;
  key: string;
  access: string;
}
