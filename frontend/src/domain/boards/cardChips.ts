// The small chips under a card's title, in the order the board chose.
import { formatFieldValue, type Card, type Field } from '@/domain/issues';
import { dayMonth } from '@/shared/lib/format';

export type Chip = {
  key: string;
  kind: 'priority' | 'due' | 'parent' | 'labels' | 'text';
  text?: string;
  title?: string;
  labels?: string[];
};
export const defaultCardFields = ['priority', 'due_date', 'parent'];

export function cardChips(c: Card, fields: string[], custom: Field[], showParent: boolean): Chip[] {
  return fields.flatMap((k): Chip[] => {
    if (k === 'priority') return c.priority ? [{ key: k, kind: 'priority' }] : [];
    if (k === 'due_date') return c.due_date ? [{ key: k, kind: 'due' }] : [];
    if (k === 'start_date')
      return c.start_date
        ? [{ key: k, kind: 'text', text: `Starts ${dayMonth(c.start_date)}` }]
        : [];
    if (k === 'parent') return showParent && c.parent ? [{ key: k, kind: 'parent' }] : [];
    if (k === 'labels')
      return c.labels?.length ? [{ key: k, kind: 'labels', labels: c.labels }] : [];
    const f = custom.find((x) => x.id === k);
    const t = f && formatFieldValue(f, c.fields?.[k]);
    return f && t ? [{ key: k, kind: 'text', text: t, title: f.name }] : [];
  });
}
