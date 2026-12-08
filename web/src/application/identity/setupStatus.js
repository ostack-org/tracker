// @ts-check
// Whether the install still waits for its first-run setup, and whether anyone
// may sign up. Asked once per page load, for the route guard; once set up, an
// install stays so.
import { setupApi } from '@/infrastructure/api/identity/setupApi.js';

/** @type {Promise<import('@/domain/identity/setup.js').SetupStatus> | null} */
let status = null;

function load() {
  status ??= setupApi.status().catch(() => {
    status = null; // ask again next time rather than lock the user out
    return { needed: false, signup: false };
  });
  return status;
}

/** @returns {Promise<boolean>} */
export const isSetupNeeded = () => load().then((s) => s.needed);

/** Whether anyone may sign up with an organization of their own. @returns {Promise<boolean>} */
export const isSignupOpen = () => load().then((s) => s.signup);

export function setupFinished() {
  status = load().then((s) => ({ ...s, needed: false }));
}
