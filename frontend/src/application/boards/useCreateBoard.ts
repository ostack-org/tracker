import { useQueryClient } from '@tanstack/vue-query';
import type { NewBoard } from '@/domain/boards/types';
import { boardApi } from '@/infrastructure/api/boards/boardApi';

export function useCreateBoard(org: () => string) {
  const qc = useQueryClient();
  return async (board: NewBoard) => {
    const created = await boardApi.create(org(), board);
    qc.invalidateQueries({ queryKey: ['boards'] });
    return created;
  };
}
