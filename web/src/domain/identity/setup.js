// @ts-check
// First-run setup of a self-hosted install, invite links and logos.

/**
 * What the person installing gives: their account and the organization.
 * @typedef {{ email: string, password: string, display_name: string, organization: string }} SetupInput
 *
 * An organization's live invite link as its admins see it.
 * @typedef {{ role: string, created_at: string, expires_at: string, created_by_id: string, created_by_name: string }} InviteLink
 *
 * Where a link leads, as anyone holding it sees it.
 * @typedef {{ subdomain: string, name: string, logo: string | null, expires_at: string }} OpenLink
 */

export const setupSteps = /** @type {const} */ ([
  { key: 'admin', label: 'Your account' },
  { key: 'org', label: 'Organization' },
  { key: 'invite', label: 'Invite your team' },
]);

/** @typedef {(typeof setupSteps)[number]['key']} SetupStep */

/**
 * The subdomain the server derives from an organization's name.
 * @param {string} name
 */
export function subdomainFor(name) {
  const s = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/-+$/, '');
  return s || 'org';
}

/** The page a link's holder opens to join. @param {string} origin @param {string} token */
export const inviteUrl = (origin, token) => `${origin}/join/${token}`;

/** @param {string} sha */
export const logoUrl = (sha) => `/v1/logos/${sha}`;

export const maxLogoBytes = 1 << 20;
const logoTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/**
 * Why a picked file can't be a logo, or null; the server checks again.
 * @param {{ type: string, size: number }} file
 * @returns {string | null}
 */
export function logoProblem(file) {
  if (!logoTypes.includes(file.type)) return 'Choose a PNG, JPEG, WebP or GIF image.';
  if (file.size > maxLogoBytes) return 'The logo must be at most 1 MB.';
  return null;
}
