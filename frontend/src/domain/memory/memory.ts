import type { Memory, MemoryDraft, MemoryKind, MemoryScope } from './types';

export const memoryKinds: MemoryKind[] = [
  'decision',
  'convention',
  'lesson',
  'fact',
  'preference',
  'handoff',
  'note',
];

export const scopeLabels: Record<MemoryScope, string> = {
  organization: 'Everyone',
  space: 'Space',
  issue: 'Work item',
  user: 'Only me',
};

/** Where a memory applies, as shown beside it. */
export function whereLabel(m: Memory): string {
  if (m.scope === 'space') return m.space ?? 'Space';
  if (m.scope === 'issue') return m.issue ?? 'Work item';
  return scopeLabels[m.scope];
}

/** The issues a memory cites, directly or through a comment or agent run. */
export const sourceRefs = (m: Memory) => [
  ...new Set(m.sources.map((s) => s.ref).filter((r): r is string => !!r)),
];

/** Whether the memory waits for a person to approve it before agents recall it. */
export const isCandidate = (m: Pick<Memory, 'state'>) => m.state === 'candidate';

/** The documents a memory cites. */
export const sourceDocuments = (m: Memory) =>
  m.sources.filter((s) => s.type === 'document' && s.id && s.space);

/** Core memory is for everyone, a space or oneself; never one work item. */
export const canBeCore = (m: Pick<Memory, 'scope'>) => m.scope !== 'issue';

export const emptyDraft = (space = ''): MemoryDraft => ({
  title: '',
  body: '',
  kind: 'decision',
  tier: 'archival',
  scope: space ? 'space' : 'organization',
  space,
  sources: '',
});

export const draftOf = (m: Memory): MemoryDraft => ({
  title: m.title,
  body: m.body,
  kind: m.kind,
  tier: m.tier,
  scope: m.scope,
  space: m.space ?? '',
  sources: [...sourceRefs(m), ...sourceDocuments(m).map((d) => `doc:${d.id}`)].join(', '),
});

/** Issue keys and documents typed as "PAY-1, doc:<id>". */
export const parseSources = (s: string) =>
  s
    .split(/[\s,]+/)
    .map((k) => k.trim())
    .filter(Boolean)
    .map((k) => (k.toLowerCase().startsWith('doc:') ? k.toLowerCase() : k.toUpperCase()));
