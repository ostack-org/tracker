// @ts-check
// One tab per view of a space: scrum boards give Backlog and Active sprints.

/**
 * @typedef {{ id: string, name: string, type: string }} BoardSummary
 * @typedef {import('@/shared/ui/navigation/tabs.js').LinkTab} LinkTab
 */

/**
 * @param {string} base the space's path
 * @param {BoardSummary[]} boards
 * @param {boolean} documents whether the space shows its Documents tab
 * @param {string} path the current path
 * @returns {LinkTab[]}
 */
export function spaceViews(base, boards, documents, path) {
  /** @returns {LinkTab} */
  const tab = (/** @type {string} */ to, /** @type {string} */ label, /** @type {string} */ icon, below = false) => ({
    to,
    label,
    icon,
    active: below ? path.startsWith(to) : path === to,
  });
  const count = (/** @type {string} */ t) => boards.filter((b) => b.type === t).length;
  const out = [tab(base, 'Summary', 'globe')];
  for (const b of boards) {
    const at = `${base}/boards/${b.id}`;
    const named = count(b.type) > 1;
    if (b.type === 'scrum') {
      out.push(tab(`${at}/backlog`, named ? `${b.name} backlog` : 'Backlog', 'list-todo'));
      out.push(tab(at, named ? b.name : 'Active sprints', 'columns3'));
    } else if (b.type === 'kanban') out.push(tab(at, named ? b.name : 'Board', 'square-kanban'));
    else out.push(tab(at, b.name, b.type === 'calendar' ? 'calendar' : b.type === 'list' ? 'chart-pie' : 'list'));
  }
  out.push(tab(`${base}/list`, 'List', 'list'));
  if (documents) out.push(tab(`${base}/docs`, 'Documents', 'file-text', true));
  return out;
}
