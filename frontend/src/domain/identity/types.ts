import type { Person } from '@/shared/domain/person';

export interface Org {
  subdomain: string;
  name: string;
  role: string;
  /** SHA-256 the logo is served under, or null. */
  logo: string | null;
}
export interface Me {
  user: { id: string; email: string; display_name: string };
  organizations: Org[];
}
export interface Member {
  id: string;
  kind: string;
  email: string;
  display_name: string;
  role: string;
  is_active: boolean;
}
export type { Person };
