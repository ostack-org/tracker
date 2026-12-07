// @ts-check
// Giving statuses their own colours. A status's colour shows wherever the
// status does; a template status belongs to org admins, a space's own to
// the space's admins, as in work settings.
import { computed, signal } from '@ostack/core/reactive/index.js';
import { useOrgRole } from '@/application/identity/index.js';
import { useSpace } from '@/application/spaces/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { atLeast } from '@/shared/domain/permission.js';
import { configApi } from '@/infrastructure/api/issues/configApi.js';
import { announceWorkConfigChange } from './events.js';

/** @typedef {ReturnType<typeof useStatusColors>} StatusColors */

/**
 * @param {() => string} org
 * @param {() => string | undefined} space
 */
export function useStatusColors(org, space) {
  const spaceInfo = useSpace(org, () => space() ?? '');
  const { isAdmin } = useOrgRole(org);
  const spaceAdmin = computed(() => !!space() && atLeast(spaceInfo.data()?.permission, 'admin'));
  const error = signal('');

  /**
   * Whether the user may recolour the status.
   * @param {Pick<import('@/domain/issues/types.js').StatusDef, 'space_specific'>} s
   */
  const canColor = (s) => (s.space_specific ? spaceAdmin() : isAdmin());

  /**
   * Sets the status's colour, or with null goes back to its category's.
   * @param {Pick<import('@/domain/issues/types.js').StatusDef, 'id' | 'space_specific'>} s
   * @param {import('@ostack/ui/lib/palette.js').PaletteColor | null} color
   */
  async function setColor(s, color) {
    error.set('');
    try {
      await configApi.update(org(), 'statuses', s.id, {
        space: s.space_specific ? space() : undefined,
        color: color ?? '',
      });
      await announceWorkConfigChange();
    } catch (e) {
      error.set(errorMessage(e, 'Could not change the colour.'));
    }
  }
  return { canColor, setColor, error };
}
