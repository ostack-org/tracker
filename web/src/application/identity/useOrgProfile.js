// @ts-check
// An organization's name and logo, which its admins change.
import { computed, read, signal, watch } from '@ostack/core/reactive/index.js';
import { mutation } from '@ostack/core/query/index.js';
import { logoProblem } from '@/domain/identity/setup.js';
import { setupApi } from '@/infrastructure/api/identity/setupApi.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useSession } from './session.js';
import { useOrgRole } from './useOrgRole.js';

/** @param {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} org */
export function useOrgProfile(org) {
  const session = useSession();
  const { current, isAdmin } = useOrgRole(org);
  const error = signal('');
  const name = signal('');
  watch(() => current()?.name, (n) => name.set(n ?? ''), { immediate: true });
  const dirty = computed(() => name().trim() !== (current()?.name ?? ''));
  /** @param {unknown} e */
  const fail = (e) => error.set(errorMessage(e));
  const reload = () => session.reload();

  const rename = mutation({
    fn: () => (error.set(''), setupApi.rename(read(org), name.peek().trim())),
    onSuccess: reload,
    onError: fail,
  });
  const upload = mutation({
    /** @param {File} file */
    fn: (file) => (error.set(''), setupApi.setLogo(read(org), file)),
    onSuccess: reload,
    onError: fail,
  });
  /** Uploads a picked file, unless it plainly can't be a logo. @param {File} file */
  function uploadLogo(file) {
    const problem = logoProblem(file);
    if (problem) error.set(problem);
    else upload.mutate(file);
  }
  const removeLogo = mutation({
    fn: () => (error.set(''), setupApi.deleteLogo(read(org))),
    onSuccess: reload,
    onError: fail,
  });
  return { current, isAdmin, name, dirty, rename, upload, uploadLogo, removeLogo, error };
}
