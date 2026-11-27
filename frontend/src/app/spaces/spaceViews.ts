// One tab per view of a space: scrum boards give Backlog and Active sprints.
import {
  Calendar,
  ChartPie,
  Columns3,
  FileText,
  Globe,
  List,
  ListTodo,
  SquareKanban,
} from 'lucide-vue-next';
import type { Component } from 'vue';
import type { BoardSummary, BoardType } from '@/domain/boards';
import type { LinkTab } from '@/shared/ui';

export function spaceViews(
  base: string,
  boards: BoardSummary[],
  documents: boolean,
  path: string,
): LinkTab[] {
  const tab = (to: string, label: string, icon: Component, below = false): LinkTab => ({
    to,
    label,
    icon,
    active: below ? path.startsWith(to) : path === to,
  });
  const count = (t: BoardType) => boards.filter((b) => b.type === t).length;
  const out = [tab(base, 'Summary', Globe)];
  for (const b of boards) {
    const at = `${base}/boards/${b.id}`;
    const named = count(b.type) > 1;
    if (b.type === 'scrum') {
      out.push(tab(`${at}/backlog`, named ? `${b.name} backlog` : 'Backlog', ListTodo));
      out.push(tab(at, named ? b.name : 'Active sprints', Columns3));
    } else if (b.type === 'kanban') out.push(tab(at, named ? b.name : 'Board', SquareKanban));
    else
      out.push(
        tab(at, b.name, b.type === 'calendar' ? Calendar : b.type === 'list' ? ChartPie : List),
      );
  }
  out.push(tab(`${base}/list`, 'List', List));
  if (documents) out.push(tab(`${base}/docs`, 'Documents', FileText, true));
  return out;
}
