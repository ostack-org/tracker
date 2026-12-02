// @ts-check

/**
 * Members matching the text, with yourself first and the rest by name.
 * @param {import('./types.js').Member[]} members
 * @param {string} text
 * @param {string | undefined} me
 */
export function searchMembers(members, text, me) {
  const t = text.trim().toLowerCase();
  return [...members]
    .sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : a.display_name.localeCompare(b.display_name)))
    .filter((m) => !t || m.display_name.toLowerCase().includes(t) || m.email.toLowerCase().includes(t));
}
