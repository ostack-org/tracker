import { atLeast } from '@/shared/domain/permission';
import type { Space } from './types';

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
