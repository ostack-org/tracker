// @ts-check
// Documents: a space's written knowledge, in groups.

/**
 * @typedef {{ id: string, name: string, position: number }} DocGroup
 * @typedef {object} DocSummary
 * @property {string} id
 * @property {string | null} group_id
 * @property {string} title
 * @property {number} position
 * @property {string} updated_at
 * @property {import('@/shared/domain/person.js').Person | null} updated_by
 *
 * @typedef {DocSummary & { space: string, body: string, version: number, created_at: string, created_by: import('@/shared/domain/person.js').Person | null }} Doc
 * @typedef {{ groups: DocGroup[], documents: DocSummary[] }} DocTree
 */
export {};
