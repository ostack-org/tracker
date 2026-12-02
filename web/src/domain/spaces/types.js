// @ts-check

/**
 * @typedef {import('../../shared/domain/person.js').Person} Person
 *
 * @typedef {object} Space
 * @property {string} [id]
 * @property {string} key
 * @property {string} name
 * @property {string} [description]
 * @property {string} [type]
 * @property {string} [access]
 * @property {Person | null} lead
 * @property {import('../../shared/domain/permission.js').Level} permission
 * @property {boolean} [documents_tab]
 * @property {string} [archived_at]
 * @property {boolean} [member] the caller belongs to the space
 *
 * @typedef {{ name: string, key: string, access: string }} NewSpace
 *
 * The fixed space roles, strongest first.
 * @typedef {'Administrator' | 'Member' | 'Viewer'} SpaceRole
 *
 * @typedef {object} SpaceMember
 * @property {string} id
 * @property {SpaceRole} role
 * @property {Person} [user]
 * @property {{ id: string, name: string }} [group]
 * @property {boolean} [is_space_lead]
 *
 * @typedef {{ id: string, name: string, members?: number }} Group
 *
 * Changes to a space's settings; absent fields stay as they are.
 * @typedef {{ name?: string, key?: string, description?: string, access?: string, lead_user_id?: string }} SpaceChanges
 */

export {};
