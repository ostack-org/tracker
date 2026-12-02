// @ts-check

/**
 * @typedef {object} Org
 * @property {string} subdomain
 * @property {string} name
 * @property {string} role
 * @property {string | null} logo SHA-256 the logo is served under, or null
 *
 * @typedef {object} Me
 * @property {{ id: string, email: string, display_name: string }} user
 * @property {Org[]} organizations
 *
 * @typedef {object} Member
 * @property {string} id
 * @property {string} kind
 * @property {string} email
 * @property {string} display_name
 * @property {string} role
 * @property {boolean} is_active
 *
 * @typedef {import('../../shared/domain/person.js').Person} Person
 */

export {};
