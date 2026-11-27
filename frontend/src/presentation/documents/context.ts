// What the sidebar's rows and groups share.
import { inject, provide, type InjectionKey } from 'vue';
import type { DocumentTree } from '@/application/documents/useDocumentTree';
import type { useDocDrag } from './useDocDrag';

export interface DocsContext {
  model: DocumentTree;
  drag: ReturnType<typeof useDocDrag>;
  /** The open document and the path documents live under. */
  current: () => string | undefined;
  path: () => string;
  newDoc: (group?: string | null) => void;
}
const key: InjectionKey<DocsContext> = Symbol('documents');
export const provideDocs = (context: DocsContext) => provide(key, context);
export const useDocs = () => inject(key)!;
