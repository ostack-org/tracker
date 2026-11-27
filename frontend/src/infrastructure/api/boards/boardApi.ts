import { del, get, orgPath, patch, post, put } from '@/infrastructure/http/client';
import type { Position } from '@/domain/boards/placement';
import type { Backlog, Board, BoardSummary, Cards, NewBoard, Sprint } from '@/domain/boards/types';

const board = (org: string, id: string) => `${orgPath(org)}/boards/${id}`;
const sprint = (org: string, id: string) => `${orgPath(org)}/sprints/${id}`;

export const boardApi = {
  list: (org: string, space?: string) =>
    get<{ boards: BoardSummary[] }>(`${orgPath(org)}/boards${space ? `?space=${space}` : ''}`).then(
      (r) => r.boards,
    ),
  get: (org: string, id: string) => get<Board>(board(org, id)),
  create: (org: string, body: NewBoard) => post<Board>(`${orgPath(org)}/boards`, body),
  update: (org: string, id: string, changes: object) => patch(board(org, id), changes),
  setColumns: (org: string, id: string, columns: object[]) =>
    put(`${board(org, id)}/columns`, { columns }),
  remove: (org: string, id: string) => del(board(org, id)),

  cards: (org: string, id: string) => get<Cards>(`${board(org, id)}/cards`),
  move: (org: string, id: string, move: { issue: string; column: string } & Position) =>
    post(`${board(org, id)}/move`, move),

  backlog: (org: string, id: string) => get<Backlog>(`${board(org, id)}/backlog`),
  moveToBacklog: (org: string, id: string, issues: string[]) =>
    post(`${board(org, id)}/backlog/issues`, { issues }),
  rank: (org: string, issues: string[], pos: Position) =>
    post(`${orgPath(org)}/rank`, { issues, before: pos.before, after: pos.after }),

  sprints: (org: string, id: string, states: string) =>
    get<{ sprints: Sprint[] }>(`${board(org, id)}/sprints?state=${states}`).then((r) => r.sprints),
  createSprint: (org: string, id: string) => post(`${board(org, id)}/sprints`),
  updateSprint: (org: string, id: string, changes: { name: string; goal: string }) =>
    patch(sprint(org, id), changes),
  deleteSprint: (org: string, id: string) => del(sprint(org, id)),
  startSprint: (org: string, id: string, period: { start_at: string; end_at: string }) =>
    post(`${sprint(org, id)}/start`, period),
  completeSprint: (org: string, id: string, moveTo: string) =>
    post(`${sprint(org, id)}/complete`, { move_to: moveTo }),
  moveToSprint: (org: string, id: string, issues: string[]) =>
    post(`${sprint(org, id)}/issues`, { issues }),
};
