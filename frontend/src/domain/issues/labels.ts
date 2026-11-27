/** Labels are single words; spaces become hyphens. */
export const normalizeLabel = (text: string) => text.trim().replace(/\s+/g, '-');
export const splitLabels = (text: string) => text.split(/[\s,]+/).filter(Boolean);
