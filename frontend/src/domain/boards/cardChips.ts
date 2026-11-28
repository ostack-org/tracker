// The small chips under a card's title, in the order the board chose.
import { formatFieldValue, type Card, type Field } from '@/domain/issues';

export type Chip = {
  key: string;
  kind: 'priority' | 'parent' | 'labels' | 'text';
  text?: string;
  title?: string;
  labels?: string[];
};
export const defaultCardFields = ['priority', 'parent'];

export function cardChips(c: Card, fields: string[], custom: Field[], showParent: boolean): Chip[] {
  return fields.flatMap((k): Chip[] => {
    if (k === 'priority') return c.priority ? [{ key: k, kind: 'priority' }] : [];
    if (k === 'parent') return showParent && c.parent ? [{ key: k, kind: 'parent' }] : [];
    if (k === 'labels')
      return c.labels?.length ? [{ key: k, kind: 'labels', labels: c.labels }] : [];
    const f = custom.find((x) => x.id === k);
    const t = f && formatFieldValue(f, c.fields?.[k]);
    return f && t ? [{ key: k, kind: 'text', text: t, title: f.name }] : [];
  });
}
