import { atLeast } from '@/shared/domain/permission';
import type { Space, SpaceMember, SpaceRole } from './types';

export const accessLabel = (access?: string) =>
  (({ open: 'Open', limited: 'Limited', private: 'Private' }) as Record<string, string>)[
    access ?? ''
  ] ??
  access ??
  '';

export const canEditSpace = (space: Space | undefined) => atLeast(space?.permission, 'edit');

/** A key from the name's initials, or its first letters. */
export function suggestKey(name: string): string {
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

/** Work item keys start with their space's key. */
export const spaceKeyOf = (issueKey: string) => issueKey.split('-')[0]!;

/** Anyone who can see an open or limited space may join it by themselves. */
export const canJoinSpace = (space: Space | undefined) =>
  !!space &&
  !space.member &&
  !space.archived_at &&
  space.permission !== 'none' &&
  (space.access === 'open' || space.access === 'limited');

export const canAdministerSpace = (space: Space | undefined) => atLeast(space?.permission, 'admin');

export const spaceRoles: { role: SpaceRole; label: string; about: string }[] = [
  { role: 'Administrator', label: 'Admin', about: 'Manages settings, access and members' },
  { role: 'Member', label: 'Member', about: 'Creates and edits work' },
  { role: 'Viewer', label: 'Viewer', about: 'Views and comments' },
];

export const accessOptions = [
  { value: 'open', label: 'Open', about: 'Everyone in the organization can view and edit' },
  { value: 'limited', label: 'Limited', about: 'Everyone can view and comment; members edit' },
  { value: 'private', label: 'Private', about: 'Only members see the space’s work' },
];

/** Members by role, strongest first, then people before groups, by name. */
export function sortMembers(members: SpaceMember[]): SpaceMember[] {
  const rank = (m: SpaceMember) => spaceRoles.findIndex((r) => r.role === m.role);
  const name = (m: SpaceMember) => m.user?.display_name ?? m.group?.name ?? '';
  return [...members].sort(
    (a, b) =>
      rank(a) - rank(b) || Number(!!a.group) - Number(!!b.group) || name(a).localeCompare(name(b)),
  );
}
