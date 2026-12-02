// @ts-check
// What the team and its coding agents remember.

/**
 * @typedef {'organization' | 'space' | 'issue' | 'user'} MemoryScope
 * @typedef {'core' | 'archival'} MemoryTier
 * @typedef {'decision' | 'convention' | 'lesson' | 'fact' | 'preference' | 'handoff' | 'note'} MemoryKind
 *
 * @typedef {object} MemorySource
 * @property {'issue' | 'document' | 'comment' | 'agent_run' | 'manual'} type
 * @property {string} [ref] an issue's key, also for a comment or run on it
 * @property {string} [id]
 * @property {string} [space] a document's space key
 * @property {string} [title] a document's title
 *
 * Something the team or a coding agent remembered, with where it came from.
 * @typedef {object} Memory
 * @property {string} id
 * @property {MemoryScope} scope
 * @property {string} [space]
 * @property {string} [issue]
 * @property {MemoryTier} tier
 * @property {MemoryKind} kind
 * @property {string} title
 * @property {string} body
 * @property {number} tokens
 * @property {number} importance
 * @property {'user' | 'agent' | 'untrusted'} trust
 * @property {'active' | 'superseded' | 'candidate'} state a candidate waits for a person's approval; agents don't recall it
 * @property {import('@/shared/domain/person.js').Person | null} author
 * @property {string} [agent]
 * @property {MemorySource[]} sources
 * @property {string} created_at
 * @property {string} updated_at
 * @property {boolean} can_edit
 * @property {boolean} [can_approve] whether the viewer may approve or reject this candidate
 *
 * @typedef {object} MemoryFilter
 * @property {string} q
 * @property {string} space
 * @property {MemoryScope | ''} scope
 * @property {MemoryTier | ''} tier
 * @property {'' | 'candidate'} state '' for what is kept; 'candidate' for what waits for approval
 *
 * @typedef {object} MemoryDraft
 * @property {string} title
 * @property {string} body
 * @property {MemoryKind} kind
 * @property {MemoryTier} tier
 * @property {MemoryScope} scope
 * @property {string} space
 * @property {string} sources
 */
export {};
