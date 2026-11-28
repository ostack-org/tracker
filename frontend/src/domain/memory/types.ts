import type { Person } from '@/shared/domain/person';

export type MemoryScope = 'organization' | 'space' | 'issue' | 'user';
export type MemoryTier = 'core' | 'archival';
export type MemoryKind =
  'decision' | 'convention' | 'lesson' | 'fact' | 'preference' | 'handoff' | 'note';

export interface MemorySource {
  type: 'issue' | 'document' | 'comment' | 'agent_run' | 'manual';
  ref?: string; // an issue's key, also for a comment or run on it
  id?: string;
  space?: string; // a document's space key
  title?: string; // a document's title
}

/** Something the team or a coding agent remembered, with where it came from. */
export interface Memory {
  id: string;
  scope: MemoryScope;
  space?: string;
  issue?: string;
  tier: MemoryTier;
  kind: MemoryKind;
  title: string;
  body: string;
  tokens: number;
  importance: number;
  trust: 'user' | 'agent' | 'untrusted';
  /** A candidate waits for a person's approval; agents don't recall it. */
  state: 'active' | 'superseded' | 'candidate';
  author: Person | null;
  agent?: string;
  sources: MemorySource[];
  created_at: string;
  updated_at: string;
  can_edit: boolean;
  /** Whether the viewer may approve or reject this candidate. */
  can_approve?: boolean;
}

export interface MemoryFilter {
  q: string;
  space: string;
  scope: MemoryScope | '';
  tier: MemoryTier | '';
  /** '' for what is kept; 'candidate' for what waits for approval. */
  state: '' | 'candidate';
}

export interface MemoryDraft {
  title: string;
  body: string;
  kind: MemoryKind;
  tier: MemoryTier;
  scope: MemoryScope;
  space: string;
  sources: string;
}
