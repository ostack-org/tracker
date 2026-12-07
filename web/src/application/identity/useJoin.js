// @ts-check
// Joining an organization through its invite link: as a new account, or as
// the person already signed in.
import { read, signal } from '@ostack/core/reactive/index.js';
import { query } from '@ostack/core/query/index.js';
import { setupApi } from '@/infrastructure/api/identity/setupApi.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useSession } from './session.js';

/** @param {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} token */
export function useJoin(token) {
  const session = useSession();
  const link = query({
    key: () => ['open-invite-link', read(token)],
    fn: () => setupApi.openLink(read(token)),
    retry: false,
  });
  const busy = signal(false);
  const error = signal('');

  /** @param {() => Promise<string>} fn @returns {Promise<string | null>} */
  async function run(fn) {
    busy.set(true);
    error.set('');
    try {
      return await fn();
    } catch (e) {
      error.set(errorMessage(e));
      return null;
    } finally {
      busy.set(false);
    }
  }
  /** @param {string} email @param {string} password @param {string} name */
  const signUp = (email, password, name) =>
    run(async () => {
      await session.register(email, password, name, read(token));
      return /** @type {import('@/domain/identity/setup.js').OpenLink} */ (link.data.peek()).subdomain;
    });
  /** @param {string} email @param {string} password */
  const logIn = (email, password) =>
    run(async () => {
      await session.login(email, password);
      return session.joinWithLink(read(token));
    });
  const joinAsMe = () => run(() => session.joinWithLink(read(token)));
  return { link, busy, error, signUp, logIn, joinAsMe };
}
