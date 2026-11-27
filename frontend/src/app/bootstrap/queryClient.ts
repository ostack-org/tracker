import { QueryClient } from '@tanstack/vue-query';
import { ApiError } from '@/shared/domain/errors';

/** Requests the server refused are not retried. */
const refused = (e: unknown) => e instanceof ApiError && e.status >= 400 && e.status < 500;

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: { queries: { staleTime: 10_000, retry: (n, e) => n < 2 && !refused(e) } },
  });
