// @ts-check
// An organization opens on For You, which lists your work in your spaces. Until
// you belong to one, as right after setting up or joining, it opens on Spaces
// instead, where you can create or join one.
import { fetchSpaces } from '@/application/spaces/index.js';

/**
 * Where to go instead of the route, if anywhere.
 * @param {import('@ostack/core/router/index.js').Route} to
 * @returns {Promise<string | undefined>}
 */
export async function landOnSpacesUntilMember(to) {
  const org = to.params.org;
  if (!org || to.path.replace(/\/$/, '') !== `/${org}`) return;
  try {
    const spaces = await fetchSpaces(org);
    if (!spaces.some((s) => s.member)) return `/${org}/spaces`;
  } catch {
    // Leave it to the page to show what went wrong.
  }
}
