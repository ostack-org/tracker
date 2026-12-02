// @ts-check
import { invalidateSpaces } from '@/application/spaces/index.js';
import { documentApi } from '@/infrastructure/api/documents/documentApi.js';

/**
 * Shows or hides a space's Documents tab.
 * @param {() => string} org
 * @param {() => string} space
 */
export function useDocumentsTab(org, space) {
  return async (/** @type {boolean} */ enabled) => {
    await documentApi.setTab(org(), space(), enabled);
    invalidateSpaces();
  };
}
