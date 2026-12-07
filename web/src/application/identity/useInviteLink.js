// @ts-check
// An organization's invite link: anyone who opens it within a day can join.
// Its token is shown once, when made; making a new link ends the old one.
import { read, signal } from '@ostack/core/reactive/index.js';
import { mutation, query, setQueryData } from '@ostack/core/query/index.js';
import { inviteUrl } from '@/domain/identity/setup.js';
import { setupApi } from '@/infrastructure/api/identity/setupApi.js';
import { errorMessage } from '@/shared/domain/errors.js';

/** @param {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} org */
export function useInviteLink(org) {
  const key = () => ['invite-link', read(org)];
  const error = signal('');
  /** The link just made, until the page is left. */
  const url = signal('');
  /** @param {unknown} e */
  const fail = (e) => error.set(errorMessage(e));

  const live = query({ key, fn: () => setupApi.inviteLink(read(org)) });
  const create = mutation({
    fn: () => (error.set(''), setupApi.createInviteLink(read(org))),
    onSuccess: (r) => {
      url.set(inviteUrl(location.origin, r.token));
      setQueryData(key(), r.link);
    },
    onError: fail,
  });
  const revoke = mutation({
    fn: () => (error.set(''), setupApi.revokeInviteLink(read(org))),
    onSuccess: () => {
      url.set('');
      setQueryData(key(), null);
    },
    onError: fail,
  });
  return { live, url, create, revoke, error };
}
