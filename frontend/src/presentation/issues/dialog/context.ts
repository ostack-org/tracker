// What the parts of the open work item dialog share.
import { inject, provide, type InjectionKey } from 'vue';
import type { useChildItems } from '@/application/issues/useChildItems';
import type { useItemLinks } from '@/application/issues/useItemLinks';
import type { WorkItemContext } from '@/application/issues/useWorkItem';
import type { Issue } from '@/domain/issues/types';

export interface DialogContext {
  work: WorkItemContext;
  children: ReturnType<typeof useChildItems>;
  links: ReturnType<typeof useItemLinks>;
  /** Which sections are unfolded. */
  open: Record<'description' | 'children' | 'links' | 'details', boolean>;
  addChild: () => void;
  addLink: () => void;
  goTo: (key: string) => void;
}
const key: InjectionKey<DialogContext> = Symbol('work-item-dialog');
export const provideDialog = (context: DialogContext) => provide(key, context);
export const useDialog = () => inject(key)!;

/** What the `agent` slot in the details gets. */
export interface ItemSlotProps {
  issueKey: string;
}

/** What a context adding its own properties to the dialog is given. */
export interface PlanningSlotProps {
  issue: Issue;
  canEdit: boolean;
  update: (changes: Record<string, unknown>) => void;
}
