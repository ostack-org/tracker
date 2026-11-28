import { del, get, orgPath, patch, post } from '@/infrastructure/http/client';
import type { Memory, MemoryFilter } from '@/domain/memory/types';

const base = (org: string) => `${orgPath(org)}/memory`;

export const memoryApi = {
  list: (org: string, f: MemoryFilter) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
    const s = q.toString();
    return get<{ memories: Memory[] }>(`${base(org)}${s ? `?${s}` : ''}`).then((r) => r.memories);
  },
  create: (org: string, body: object) =>
    post<{ memory: Memory; duplicate: boolean; conflicts?: Memory[] }>(base(org), body),
  /** Lets agents recall a candidate an agent proposed. */
  approve: (org: string, id: string) => post<Memory>(`${base(org)}/${id}/approve`),
  update: (org: string, id: string, changes: object) =>
    patch<Memory>(`${base(org)}/${id}`, changes),
  remove: (org: string, id: string) => del(`${base(org)}/${id}`),
};
