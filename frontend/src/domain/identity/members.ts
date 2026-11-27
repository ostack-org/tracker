import type { Member } from './types';

/** Members matching the text, with yourself first and the rest by name. */
export function searchMembers(members: Member[], text: string, me: string | undefined): Member[] {
  const t = text.trim().toLowerCase();
  return [...members]
    .sort((a, b) =>
      a.id === me ? -1 : b.id === me ? 1 : a.display_name.localeCompare(b.display_name),
    )
    .filter(
      (m) => !t || m.display_name.toLowerCase().includes(t) || m.email.toLowerCase().includes(t),
    );
}
