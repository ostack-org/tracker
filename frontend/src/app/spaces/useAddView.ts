import { useMutation } from '@tanstack/vue-query';
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { type BoardType } from '@/domain/boards';
import { useCreateBoard } from '@/application/boards';
import { useDocumentsTab } from '@/application/documents';

export type ViewType = BoardType | 'docs';

export function useAddView(
  at: () => { org: string; space: string; spaceName: string | undefined },
  done: () => void,
) {
  const router = useRouter();
  const createBoard = useCreateBoard(() => at().org);
  const setDocumentsTab = useDocumentsTab(
    () => at().org,
    () => at().space,
  );
  const form = ref<{ name: string; type: ViewType; request: string }>({
    name: '',
    type: 'kanban',
    request: '',
  });
  const create = useMutation({
    mutationFn: async () => {
      const { type, name, request } = form.value;
      if (type === 'docs') {
        await setDocumentsTab(true);
        return null;
      }
      const { space, spaceName } = at();
      return createBoard({
        name: name || `${spaceName ?? space} ${type === 'scrum' ? 'sprints' : 'board'}`,
        type,
        space,
        request: request || undefined,
      });
    },
    onSuccess: (board) => {
      done();
      const base = `/${at().org}/spaces/${at().space}`;
      if (!board) return router.push(`${base}/docs`);
      router.push(`${base}/boards/${board.id}${board.type === 'scrum' ? '/backlog' : ''}`);
    },
  });
  return { form, create };
}
