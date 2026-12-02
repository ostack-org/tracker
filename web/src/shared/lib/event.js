// @ts-check

/**
 * A domain event. A context publishes what happened; others subscribe to react,
 * so the publisher never depends on them.
 * @template T
 */
export function createEvent() {
  /** @type {Set<(payload: T) => void>} */
  const handlers = new Set();
  return {
    /** @param {(payload: T) => void} handler */
    subscribe: (handler) => {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    /** @param {T} payload */
    publish: (payload) => handlers.forEach((h) => h(payload)),
  };
}
