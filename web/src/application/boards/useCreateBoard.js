// @ts-check
import { invalidate } from '@ostack/core/query/index.js';
import { boardApi } from '@/infrastructure/api/boards/boardApi.js';

/** @param {() => string} org */
export function useCreateBoard(org) {
  return async (/** @type {import('@/domain/boards/types.js').NewBoard} */ board) => {
    const created = await boardApi.create(org(), board);
    invalidate(['boards']);
    return created;
  };
}
