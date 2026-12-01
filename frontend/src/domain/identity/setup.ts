// First-run setup of a self-hosted install, invite links and logos.

/** What the person installing gives: their account and the organization. */
export interface SetupInput {
  email: string;
  password: string;
  display_name: string;
  organization: string;
}

export const setupSteps = [
  { key: 'admin', label: 'Your account' },
  { key: 'org', label: 'Organization' },
  { key: 'invite', label: 'Invite your team' },
] as const;

/** An organization's live invite link as its admins see it. */
export interface InviteLink {
  role: string;
  created_at: string;
  expires_at: string;
  created_by_id: string;
  created_by_name: string;
}

/** Where a link leads, as anyone holding it sees it. */
export interface OpenLink {
  subdomain: string;
  name: string;
  logo: string | null;
  expires_at: string;
}

/** The subdomain the server derives from an organization's name. */
export function subdomainFor(name: string): string {
  const s = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/-+$/, '');
  return s || 'org';
}

/** The page a link's holder opens to join. */
export const inviteUrl = (origin: string, token: string) => `${origin}/join/${token}`;

export const logoUrl = (sha: string) => `/v1/logos/${sha}`;

export const maxLogoBytes = 1 << 20;
const logoTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/** Why a picked file can't be a logo, or null; the server checks again. */
export function logoProblem(file: { type: string; size: number }): string | null {
  if (!logoTypes.includes(file.type)) return 'Choose a PNG, JPEG, WebP or GIF image.';
  if (file.size > maxLogoBytes) return 'The logo must be at most 1 MB.';
  return null;
}
