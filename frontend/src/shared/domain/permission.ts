export type Level = 'none' | 'view' | 'edit' | 'admin';
const order: Level[] = ['none', 'view', 'edit', 'admin'];
/** Whether a permission reaches the needed level. */
export const atLeast = (have: Level | undefined, need: Level) =>
  order.indexOf(have ?? 'none') >= order.indexOf(need);
