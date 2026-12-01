import type { QueryClient } from '@tanstack/vue-query';
import type { Router } from 'vue-router';
import { fetchSpaces } from '@/application/spaces';

/**
 * An organization opens on For You, which lists your work in your spaces. Until
 * you belong to one, as right after setting up or joining, it opens on Spaces
 * instead, where you can create or join one.
 */
export function landOnSpacesUntilMember(router: Router, qc: QueryClient) {
  router.beforeEach(async (to) => {
    const org = to.params.org;
    if (typeof org !== 'string' || to.path.replace(/\/$/, '') !== `/${org}`) return;
    try {
      const spaces = await fetchSpaces(qc, org);
      if (!spaces.some((s) => s.member)) return `/${org}/spaces`;
    } catch {
      // Leave it to the page to show what went wrong.
    }
  });
}
