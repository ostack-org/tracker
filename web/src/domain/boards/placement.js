// @ts-check
// Where a moved card lands, for the rank API and the optimistic update.

/**
 * @typedef {import('@/domain/issues/types.js').Card} Card
 * @typedef {import('./types.js').Backlog} Backlog
 * @typedef {{ before?: string, after?: string }} Position
 */

/**
 * The new neighbour of a card dropped at `index` of the list as shown.
 * @param {Card[]} cards
 * @param {number} index
 * @returns {Position}
 */
export function neighbours(cards, index) {
  if (cards[index]) return { before: cards[index].key };
  if (cards[index - 1]) return { after: cards[index - 1].key };
  return {};
}
/** @param {Card[]} cards @param {string} key @param {number} index */
export const staysPut = (cards, key, index) => cards.findIndex((c) => c.key === key) === index;

/** @param {Card[]} cards @param {string} key */
export const without = (cards, key) => cards.filter((c) => c.key !== key);

/**
 * The list with the card moved next to its new neighbour.
 * @param {Card[]} cards
 * @param {Card} card
 * @param {Position} pos
 */
export function place(cards, card, pos) {
  const out = without(cards, card.key);
  const ref = pos.before ?? pos.after;
  let i = ref ? out.findIndex((c) => c.key === ref) : out.length;
  if (pos.after) i++;
  out.splice(i < 0 ? out.length : i, 0, card);
  return out;
}

/**
 * The backlog after moving a card into the backlog or a sprint.
 * @param {Backlog} old
 * @param {string} key
 * @param {string} to
 * @param {Position} pos
 * @returns {Backlog}
 */
export function moveInBacklog(old, key, to, pos) {
  const card = /** @type {Card} */ ([...old.backlog, ...old.sprints.flatMap((s) => s.cards)].find((c) => c.key === key));
  /** @param {Card[]} cards @param {boolean} target */
  const into = (cards, target) => (target ? place(cards, card, pos) : without(cards, key));
  return {
    ...old,
    backlog: into(old.backlog, to === 'backlog'),
    sprints: old.sprints.map((s) => ({ ...s, cards: into(s.cards, s.sprint.id === to) })),
  };
}
