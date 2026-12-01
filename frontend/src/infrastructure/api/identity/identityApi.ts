import { api, del, get, orgPath, post, type Tokens } from '@/infrastructure/http/client';
import type { ApiToken, NewApiToken } from '@/domain/identity/apiTokens';
import type { Me, Member } from '@/domain/identity/types';

export const identityApi = {
  me: () => get<Me>('/v1/me'),
  login: (email: string, password: string) => post<Tokens>('/v1/auth/login', { email, password }),
  register: (email: string, password: string, display_name: string, invite_link?: string) =>
    post('/v1/auth/register', { email, password, display_name, invite_link }),
  // Signing out must not try to refresh an already dead session.
  logout: () => api('POST', '/v1/auth/logout', {}, false),
  createOrg: (subdomain: string, name: string) => post('/v1/orgs', { subdomain, name }),
  members: (org: string) =>
    get<{ members: Member[] }>(`${orgPath(org)}/members`).then((r) => r.members),
  tokens: (org: string) =>
    get<{ tokens: ApiToken[] | null }>(`${orgPath(org)}/tokens`).then((r) => r.tokens ?? []),
  createToken: (org: string, t: NewApiToken) =>
    post<{ id: string; token: string }>(`${orgPath(org)}/tokens`, t),
  revokeToken: (org: string, id: string) => del(`${orgPath(org)}/tokens/${id}`),
};
