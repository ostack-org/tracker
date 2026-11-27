/** The status colour families a theme defines. */
export type Tone = 'todo' | 'prog' | 'done';
export const softTone = (t: Tone) => ({ background: `var(--${t}-bg)`, color: `var(--${t}-text)` });
export const boldTone = (t: Tone) => ({
  background: `var(--${t}-bold)`,
  color: `var(--${t}-bold-text)`,
});
