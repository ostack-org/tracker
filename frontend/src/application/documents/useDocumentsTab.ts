import { useQueryClient } from '@tanstack/vue-query';
import { invalidateSpaces } from '@/application/spaces';
import { documentApi } from '@/infrastructure/api/documents/documentApi';

/** Shows or hides a space's Documents tab. */
export function useDocumentsTab(org: () => string, space: () => string) {
  const qc = useQueryClient();
  return async (enabled: boolean) => {
    await documentApi.setTab(org(), space(), enabled);
    invalidateSpaces(qc);
  };
}
