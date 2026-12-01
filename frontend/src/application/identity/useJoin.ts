// Joining an organization through its invite link: as a new account, or as
// the person already signed in.
import { useQuery } from '@tanstack/vue-query';
import { computed, ref, toValue, type MaybeRefOrGetter } from 'vue';
import { setupApi } from '@/infrastructure/api/identity/setupApi';
import { errorMessage } from '@/shared/domain/errors';
import { useSession } from './session';

export function useJoin(token: MaybeRefOrGetter<string>) {
  const session = useSession();
  const link = useQuery({
    queryKey: computed(() => ['open-invite-link', toValue(token)]),
    queryFn: () => setupApi.openLink(toValue(token)),
    retry: false,
  });
  const busy = ref(false);
  const error = ref('');

  async function run(fn: () => Promise<string>) {
    busy.value = true;
    error.value = '';
    try {
      return await fn();
    } catch (e) {
      error.value = errorMessage(e);
      return null;
    } finally {
      busy.value = false;
    }
  }
  const signUp = (email: string, password: string, name: string) =>
    run(async () => {
      await session.register(email, password, name, toValue(token));
      return link.data.value!.subdomain;
    });
  const logIn = (email: string, password: string) =>
    run(async () => {
      await session.login(email, password);
      return session.joinWithLink(toValue(token));
    });
  const joinAsMe = () => run(() => session.joinWithLink(toValue(token)));
  return { link, busy, error, signUp, logIn, joinAsMe };
}
