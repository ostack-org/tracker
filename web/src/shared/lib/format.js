// @ts-check
// Small display helpers.

/** @type {[number, string][]} */
const units = [
  [60, 'minute'],
  [3600, 'hour'],
  [86400, 'day'],
  [604800, 'week'],
  [2629800, 'month'],
  [31557600, 'year'],
];

/**
 * @param {string | Date} d
 * @returns {string}
 */
export function ago(d) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  let i = 0;
  while (i + 1 < units.length && s >= units[i + 1][0]) i++;
  const [n, name] = units[i];
  const v = Math.floor(s / n);
  return `${v} ${name}${v === 1 ? '' : 's'} ago`;
}

/** @param {string} d */
export const dateTime = (d) =>
  new Date(d).toLocaleString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

/** @param {string | null} d */
export const shortDate = (d) =>
  d
    ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    : '';

/**
 * "3 Jan"; a plain date is read as local, not UTC.
 * @param {string | null} d
 */
export const dayMonth = (d) =>
  d
    ? new Date(d.length === 10 ? `${d}T00:00` : d).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
      })
    : '';

/**
 * @param {number} n
 * @param {string} word
 */
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const DAY_MS = 86_400_000;
