// Editing a board: its name, columns and card fields.
import { useQueryClient } from '@tanstack/vue-query';
import { computed, reactive, ref } from 'vue';
import { useIssueConfig, useLayout } from '@/application/issues';
import { errorMessage } from '@/shared/domain/errors';
import { hasColumns } from '@/domain/boards/columns';
import {
  cardFieldOptions,
  columnDrafts,
  columnsPayload,
  newColumn,
} from '@/domain/boards/settingsDraft';
import type { Board } from '@/domain/boards/types';
import { boardApi } from '@/infrastructure/api/boards/boardApi';

export type SettingsTab = 'general' | 'columns' | 'cards';
export type BoardSettingsModel = ReturnType<typeof useBoardSettings>;

export function useBoardSettings(
  org: () => string,
  board: () => Board,
  on: { saved: () => void; removed: () => void },
) {
  const qc = useQueryClient();
  const config = useIssueConfig(org, () => board().space);
  const layout = useLayout(org, () => board().space);
  const columned = computed(() => hasColumns(board().type));

  const tab = ref<SettingsTab>('general');
  const name = ref(board().name);
  const columns = ref(columnDrafts(board().columns));
  const cardFields = ref([...board().settings.card_fields]);
  const error = ref(''),
    saving = ref(false);

  const statuses = computed(() => config.data.value?.statuses ?? []);
  const unmapped = computed(() =>
    statuses.value.filter((s) => !columns.value.some((c) => c.statuses.includes(s.id))),
  );
  const cardOptions = computed(() => cardFieldOptions(layout.data.value?.fields ?? []));
  let seq = board().columns.length;
  const addColumn = () => {
    columns.value.push(newColumn(seq++));
  };

  const invalid = (message: string, at: SettingsTab) => {
    error.value = message;
    tab.value = at;
  };
  async function save() {
    error.value = '';
    if (!name.value.trim()) return invalid('The board needs a name.', 'general');
    if (columned.value && (!columns.value.length || columns.value.some((c) => !c.name.trim())))
      return invalid('Every column needs a name.', 'columns');
    saving.value = true;
    try {
      const id = board().id;
      await boardApi.update(org(), id, {
        name: name.value.trim(),
        settings: { card_fields: cardFields.value },
      });
      if (columned.value) await boardApi.setColumns(org(), id, columnsPayload(columns.value));
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['board', org(), id] }),
        qc.invalidateQueries({ queryKey: ['cards', org(), id] }),
        qc.invalidateQueries({ queryKey: ['boards', org()] }),
      ]);
      on.saved();
    } catch (e) {
      error.value = errorMessage(e, 'Could not save the board.');
    } finally {
      saving.value = false;
    }
  }
  async function remove() {
    try {
      await boardApi.remove(org(), board().id);
      await qc.invalidateQueries({ queryKey: ['boards', org()] });
      on.removed();
    } catch (e) {
      error.value = errorMessage(e, 'Could not delete the board.');
    }
  }
  return reactive({
    tab,
    name,
    columns,
    cardFields,
    error,
    saving,
    columned,
    statuses,
    unmapped,
    cardOptions,
    addColumn,
    save,
    remove,
  });
}
