export const priorityOrder = ['Highest', 'High', 'Medium', 'Low', 'Lowest'];
const lit: Record<string, number> = {
  high: 3,
  major: 3,
  medium: 2,
  normal: 2,
  low: 1,
  minor: 1,
  lowest: 0,
  trivial: 0,
};
export const priorityRank = (name: string | null) => {
  const i = priorityOrder.indexOf(name ?? '');
  return i < 0 ? 9 : i;
};

/** How a priority name reads: urgent ones stand out, the rest show 0 to 3 bars. */
export function priorityStrength(name: string | null | undefined) {
  const p = (name ?? '').toLowerCase();
  return { urgent: ['highest', 'critical', 'blocker', 'urgent'].includes(p), level: lit[p] ?? 0 };
}
