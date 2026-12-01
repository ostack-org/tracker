// Questions the app asks in its own dialog rather than the browser's. One is
// open at a time; UiDialogHost, mounted once at the root, draws it.
import { readonly, shallowRef } from 'vue';

export interface ConfirmQuestion {
  title: string;
  message?: string;
  /** What the confirming button says, e.g. "Delete". */
  action: string;
  /** For what can't be undone: a red button, with Cancel focused first. */
  danger?: boolean;
}
export interface TextQuestion {
  title: string;
  label: string;
  value?: string;
  action: string;
}
export type Question =
  | (ConfirmQuestion & { kind: 'confirm'; answer: (value: boolean) => void })
  | (TextQuestion & { kind: 'text'; answer: (value: string | null) => void });

const current = shallowRef<Question | null>(null);
export const question = readonly(current);

/** Closes the open question unanswered, as Cancel does. */
export function dismissQuestion() {
  const q = current.value;
  current.value = null;
  if (q?.kind === 'confirm') q.answer(false);
  else q?.answer(null);
}
export function settleQuestion() {
  current.value = null;
}

export function askToConfirm(q: ConfirmQuestion): Promise<boolean> {
  dismissQuestion();
  return new Promise((answer) => (current.value = { ...q, kind: 'confirm', answer }));
}
/** Resolves to null when cancelled. */
export function askForText(q: TextQuestion): Promise<string | null> {
  dismissQuestion();
  return new Promise((answer) => (current.value = { ...q, kind: 'text', answer }));
}
