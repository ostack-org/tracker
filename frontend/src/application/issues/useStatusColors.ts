// Giving statuses their own colours. A status's colour shows wherever the
// status does; a template status belongs to org admins, a space's own to
// the space's admins, as in work settings.
import { useQueryClient } from '@tanstack/vue-query';
import { computed, ref } from 'vue';
import { useOrgRole } from '@/application/identity';
import { useSpace } from '@/application/spaces';
import { errorMessage } from '@/shared/domain/errors';
import type { PaletteColor } from '@/shared/domain/palette';
import { atLeast } from '@/shared/domain/permission';
import type { StatusDef } from '@/domain/issues/types';
import { configApi } from '@/infrastructure/api/issues/configApi';
import { announceWorkConfigChange } from './events';

export type StatusColors = ReturnType<typeof useStatusColors>;

export function useStatusColors(org: () => string, space: () => string | undefined) {
  const qc = useQueryClient();
  const spaceInfo = useSpace(org, () => space() ?? '');
  const { isAdmin } = useOrgRole(org);
  const spaceAdmin = computed(
    () => !!space() && atLeast(spaceInfo.data.value?.permission, 'admin'),
  );
  const error = ref('');

  /** Whether the user may recolour the status. */
  const canColor = (s: Pick<StatusDef, 'space_specific'>) =>
    s.space_specific ? spaceAdmin.value : isAdmin.value;

  /** Sets the status's colour, or with null goes back to its category's. */
  async function setColor(s: Pick<StatusDef, 'id' | 'space_specific'>, color: PaletteColor | null) {
    error.value = '';
    try {
      await configApi.update(org(), 'statuses', s.id, {
        space: s.space_specific ? space() : undefined,
        color: color ?? '',
      });
      await announceWorkConfigChange(qc);
    } catch (e) {
      error.value = errorMessage(e, 'Could not change the colour.');
    }
  }
  return { canColor, setColor, error };
}
