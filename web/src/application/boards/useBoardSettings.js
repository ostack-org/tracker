// @ts-check
// Editing a board: its name, columns and card fields. Columns are drafts that
// change in place; call touchColumns after one does.
import { computed, signal } from '@ostack/core/reactive/index.js';
import { invalidate } from '@ostack/core/query/index.js';
import { useIssueConfig, useLayout, useStatusColors } from '@/application/issues/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { hasColumns } from '@/domain/boards/columns.js';
import { cardFieldOptions, columnDrafts, columnsPayload, newColumn } from '@/domain/boards/settingsDraft.js';
import { boardApi } from '@/infrastructure/api/boards/boardApi.js';

/**
 * @typedef {'general' | 'columns' | 'cards'} SettingsTab
 * @typedef {ReturnType<typeof useBoardSettings>} BoardSettingsModel
 */

/**
 * @param {() => string} org
 * @param {() => import('@/domain/boards/types.js').Board} board
 * @param {{ saved: () => void, removed: () => void }} on
 */
export function useBoardSettings(org, board, on) {
  const config = useIssueConfig(org, () => board().space);
  const layout = useLayout(org, () => board().space);
  const columned = computed(() => hasColumns(board().type));

  const tab = signal(/** @type {SettingsTab} */ ('general'));
  const name = signal(board().name);
  const columns = signal(columnDrafts(board().columns));
  const cardFields = signal([...board().settings.card_fields]);
  const error = signal('');
  const saving = signal(false);

  const statuses = computed(() => config.data()?.statuses ?? []);
  const unmapped = computed(() => statuses().filter((s) => !columns().some((c) => c.statuses.includes(s.id))));
  const cardOptions = computed(() => cardFieldOptions(layout.data()?.fields ?? []));
  // A status's colour belongs to the status, not the board: it changes at
  // once and shows everywhere, apart from the board's Save.
  const colors = useStatusColors(org, () => board().space);
  /** @param {import('@/domain/issues/types.js').StatusDef} s */
  const canColor = (s) => colors.canColor(s);
  /** @param {import('@/domain/issues/types.js').StatusDef} s @param {import('@ostack/ui/lib/palette.js').PaletteColor | null} color */
  async function recolor(s, color) {
    await colors.setColor(s, color);
    if (colors.error.peek()) error.set(colors.error.peek());
  }
  let seq = board().columns.length;
  /** Tells readers that a column draft changed in place. */
  const touchColumns = () => columns.set([...columns.peek()]);
  const addColumn = () => columns.set([...columns.peek(), newColumn(seq++)]);

  /** @param {string} message @param {SettingsTab} at */
  const invalid = (message, at) => {
    error.set(message);
    tab.set(at);
  };
  async function save() {
    error.set('');
    if (!name.peek().trim()) return invalid('The board needs a name.', 'general');
    if (columned.peek() && (!columns.peek().length || columns.peek().some((c) => !c.name.trim())))
      return invalid('Every column needs a name.', 'columns');
    saving.set(true);
    try {
      const id = board().id;
      await boardApi.update(org(), id, { name: name.peek().trim(), settings: { card_fields: cardFields.peek() } });
      if (columned.peek()) await boardApi.setColumns(org(), id, columnsPayload(columns.peek()));
      await Promise.all([invalidate(['board', org(), id]), invalidate(['cards', org(), id]), invalidate(['boards', org()])]);
      on.saved();
    } catch (e) {
      error.set(errorMessage(e, 'Could not save the board.'));
    } finally {
      saving.set(false);
    }
  }
  async function remove() {
    try {
      await boardApi.remove(org(), board().id);
      await invalidate(['boards', org()]);
      on.removed();
    } catch (e) {
      error.set(errorMessage(e, 'Could not delete the board.'));
    }
  }
  return {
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
    canColor,
    recolor,
    touchColumns,
    addColumn,
    save,
    remove,
  };
}
