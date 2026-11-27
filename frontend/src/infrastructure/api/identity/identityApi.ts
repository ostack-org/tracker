import { api, get, orgPath, post, type Tokens } from '@/infrastructure/http/client';
import type { Me, Member } from '@/domain/identity/types';

export const identityApi = {
  me: () => get<Me>('/v1/me'),
  login: (email: string, password: string) => post<Tokens>('/v1/auth/login', { email, password }),
  register: (email: string, password: string, display_name: string) =>
    post('/v1/auth/register', { email, password, display_name }),
  // Signing out must not try to refresh an already dead session.
  logout: () => api('POST', '/v1/auth/logout', {}, false),
  createOrg: (subdomain: string, name: string) => post('/v1/orgs', { subdomain, name }),
  members: (org: string) =>
    get<{ members: Member[] }>(`${orgPath(org)}/members`).then((r) => r.members),
};
