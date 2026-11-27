/**
 * A domain event. A context publishes what happened; others subscribe to react,
 * so the publisher never depends on them.
 */
export function createEvent<T>() {
  const handlers = new Set<(payload: T) => void>();
  return {
    subscribe: (handler: (payload: T) => void) => {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    publish: (payload: T) => handlers.forEach((h) => h(payload)),
  };
}
