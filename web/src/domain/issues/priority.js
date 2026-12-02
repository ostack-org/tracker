// @ts-check
export const priorityOrder = ['Highest', 'High', 'Medium', 'Low', 'Lowest'];
/** @type {Record<string, number>} */
const lit = {
  high: 3,
  major: 3,
  medium: 2,
  normal: 2,
  low: 1,
  minor: 1,
  lowest: 0,
  trivial: 0,
};
/** @param {string | null} name */
export const priorityRank = (name) => {
  const i = priorityOrder.indexOf(name ?? '');
  return i < 0 ? 9 : i;
};

/**
 * How a priority name reads: urgent ones stand out, the rest show 0 to 3 bars.
 * @param {string | null | undefined} name
 */
export function priorityStrength(name) {
  const p = (name ?? '').toLowerCase();
  return { urgent: ['highest', 'critical', 'blocker', 'urgent'].includes(p), level: lit[p] ?? 0 };
}
