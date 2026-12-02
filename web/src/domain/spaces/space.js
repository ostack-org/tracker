// @ts-check
import { atLeast } from '@/shared/domain/permission.js';

/** @typedef {import('./types.js').Space} Space @typedef {import('./types.js').SpaceMember} SpaceMember */

/** @type {Record<string, string>} */
const accessLabels = { open: 'Open', limited: 'Limited', private: 'Private' };
/** @param {string} [access] */
export const accessLabel = (access) => accessLabels[access ?? ''] ?? access ?? '';

/** @param {Space | undefined} space */
export const canEditSpace = (space) => atLeast(space?.permission, 'edit');

/** A key from the name's initials, or its first letters. @param {string} name */
export function suggestKey(name) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 4)
    .toUpperCase();
  return (
    initials ||
    name
      .replace(/[^A-Za-z]/g, '')
      .slice(0, 3)
      .toUpperCase()
  );
}

/** Work item keys start with their space's key. @param {string} issueKey */
export const spaceKeyOf = (issueKey) => issueKey.split('-')[0];

/** Anyone who can see an open or limited space may join it by themselves. @param {Space | undefined} space */
export const canJoinSpace = (space) =>
  !!space &&
  !space.member &&
  !space.archived_at &&
  space.permission !== 'none' &&
  (space.access === 'open' || space.access === 'limited');

/** @param {Space | undefined} space */
export const canAdministerSpace = (space) => atLeast(space?.permission, 'admin');

/** @type {{ role: import('./types.js').SpaceRole, label: string, about: string }[]} */
export const spaceRoles = [
  { role: 'Administrator', label: 'Admin', about: 'Manages settings, access and members' },
  { role: 'Member', label: 'Member', about: 'Creates and edits work' },
  { role: 'Viewer', label: 'Viewer', about: 'Views and comments' },
];

export const accessOptions = [
  { value: 'open', label: 'Open', about: 'Everyone in the organization can view and edit' },
  { value: 'limited', label: 'Limited', about: 'Everyone can view and comment; members edit' },
  { value: 'private', label: 'Private', about: 'Only members see the space’s work' },
];

/** Members by role, strongest first, then people before groups, by name. @param {SpaceMember[]} members */
export function sortMembers(members) {
  /** @param {SpaceMember} m */
  const rank = (m) => spaceRoles.findIndex((r) => r.role === m.role);
  /** @param {SpaceMember} m */
  const name = (m) => m.user?.display_name ?? m.group?.name ?? '';
  return [...members].sort(
    (a, b) => rank(a) - rank(b) || Number(!!a.group) - Number(!!b.group) || name(a).localeCompare(name(b)),
  );
}
