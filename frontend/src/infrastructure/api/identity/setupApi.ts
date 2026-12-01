import { api, del, get, orgPath, patch, post, type Tokens } from '@/infrastructure/http/client';
import type { InviteLink, OpenLink, SetupInput } from '@/domain/identity/setup';

/** First-run setup, invite links and the organization's name and logo. */
export const setupApi = {
  status: () => get<{ needed: boolean }>('/v1/setup').then((r) => r.needed),
  setUp: (input: SetupInput) => post<{ tokens: Tokens; organization: string }>('/v1/setup', input),

  inviteLink: (org: string) =>
    get<{ link: InviteLink | null }>(`${orgPath(org)}/invite-link`).then((r) => r.link),
  createInviteLink: (org: string) =>
    post<{ token: string; link: InviteLink }>(`${orgPath(org)}/invite-link`),
  revokeInviteLink: (org: string) => del(`${orgPath(org)}/invite-link`),
  openLink: (token: string) => get<OpenLink>(`/v1/invite-links/${encodeURIComponent(token)}`),
  join: (token: string) =>
    post<{ organization: string }>(`/v1/invite-links/${encodeURIComponent(token)}/join`),

  rename: (org: string, name: string) => patch(orgPath(org), { name }),
  setLogo: (org: string, file: Blob) =>
    api<{ logo: string }>('PUT', `${orgPath(org)}/logo`, file).then((r) => r.logo),
  deleteLogo: (org: string) => del(`${orgPath(org)}/logo`),
};
