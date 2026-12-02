// @ts-check
/** @typedef {import('./types.js').Link} Link */

/**
 * Both directions of every link type, as sentences to pick from.
 * @param {import('./types.js').LinkType[]} types
 */
export const linkPhrases = (types) =>
  types.flatMap((t) => (t.outward === t.inward ? [t.outward] : [t.outward, t.inward]));

/**
 * @param {Link[]} links
 * @returns {[string, Link[]][]}
 */
export function groupByPhrase(links) {
  /** @type {Map<string, Link[]>} */
  const groups = new Map();
  for (const l of links) groups.set(l.phrase, [...(groups.get(l.phrase) ?? []), l]);
  return [...groups];
}
