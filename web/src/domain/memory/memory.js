// @ts-check
/**
 * @typedef {import('./types.js').Memory} Memory
 * @typedef {import('./types.js').MemoryDraft} MemoryDraft
 * @typedef {import('./types.js').MemoryKind} MemoryKind
 * @typedef {import('./types.js').MemoryScope} MemoryScope
 */

/** @type {MemoryKind[]} */
export const memoryKinds = ['decision', 'convention', 'lesson', 'fact', 'preference', 'handoff', 'note'];

/** @type {Record<MemoryScope, string>} */
export const scopeLabels = {
  organization: 'Everyone',
  space: 'Space',
  issue: 'Work item',
  user: 'Only me',
};

/** Where a memory applies, as shown beside it. @param {Memory} m */
export function whereLabel(m) {
  if (m.scope === 'space') return m.space ?? 'Space';
  if (m.scope === 'issue') return m.issue ?? 'Work item';
  return scopeLabels[m.scope];
}

/** The issues a memory cites, directly or through a comment or agent run. @param {Memory} m */
export const sourceRefs = (m) => [...new Set(m.sources.map((s) => s.ref).filter((r) => !!r))];

/** Whether the memory waits for a person to approve it before agents recall it. @param {Pick<Memory, 'state'>} m */
export const isCandidate = (m) => m.state === 'candidate';

/** The documents a memory cites. @param {Memory} m */
export const sourceDocuments = (m) => m.sources.filter((s) => s.type === 'document' && s.id && s.space);

/** Core memory is for everyone, a space or oneself; never one work item. @param {Pick<Memory, 'scope'>} m */
export const canBeCore = (m) => m.scope !== 'issue';

/** @param {string} [space] @returns {MemoryDraft} */
export const emptyDraft = (space = '') => ({
  title: '',
  body: '',
  kind: 'decision',
  tier: 'archival',
  scope: space ? 'space' : 'organization',
  space,
  sources: '',
});

/** @param {Memory} m @returns {MemoryDraft} */
export const draftOf = (m) => ({
  title: m.title,
  body: m.body,
  kind: m.kind,
  tier: m.tier,
  scope: m.scope,
  space: m.space ?? '',
  sources: [...sourceRefs(m), ...sourceDocuments(m).map((d) => `doc:${d.id}`)].join(', '),
});

/** Issue keys and documents typed as "PAY-1, doc:<id>". @param {string} s */
export const parseSources = (s) =>
  s
    .split(/[\s,]+/)
    .map((k) => k.trim())
    .filter(Boolean)
    .map((k) => (k.toLowerCase().startsWith('doc:') ? k.toLowerCase() : k.toUpperCase()));
