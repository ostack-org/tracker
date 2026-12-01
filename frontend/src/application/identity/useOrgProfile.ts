// An organization's name and logo, which its admins change.
import { useMutation } from '@tanstack/vue-query';
import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue';
import { logoProblem } from '@/domain/identity/setup';
import { setupApi } from '@/infrastructure/api/identity/setupApi';
import { errorMessage } from '@/shared/domain/errors';
import { useSession } from './session';
import { useOrgRole } from './useOrgRole';

export function useOrgProfile(org: MaybeRefOrGetter<string>) {
  const session = useSession();
  const { current, isAdmin } = useOrgRole(org);
  const error = ref('');
  const name = ref('');
  watch(
    () => current.value?.name,
    (n) => (name.value = n ?? ''),
    { immediate: true },
  );
  const dirty = computed(() => name.value.trim() !== (current.value?.name ?? ''));
  const fail = (e: unknown) => (error.value = errorMessage(e));

  const rename = useMutation({
    mutationFn: () => setupApi.rename(toValue(org), name.value.trim()),
    onMutate: () => (error.value = ''),
    onSuccess: () => session.reload(),
    onError: fail,
  });
  const upload = useMutation({
    mutationFn: (file: File) => setupApi.setLogo(toValue(org), file),
    onMutate: () => (error.value = ''),
    onSuccess: () => session.reload(),
    onError: fail,
  });
  /** Uploads a picked file, unless it plainly can't be a logo. */
  function uploadLogo(file: File) {
    const problem = logoProblem(file);
    if (problem) error.value = problem;
    else upload.mutate(file);
  }
  const removeLogo = useMutation({
    mutationFn: () => setupApi.deleteLogo(toValue(org)),
    onMutate: () => (error.value = ''),
    onSuccess: () => session.reload(),
    onError: fail,
  });
  return { current, isAdmin, name, dirty, rename, upload, uploadLogo, removeLogo, error };
}
