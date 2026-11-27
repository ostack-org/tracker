import { useMutation, useQueryClient } from '@tanstack/vue-query';
import { ref, watch } from 'vue';
import { suggestKey } from '@/domain/spaces/space';
import type { Space } from '@/domain/spaces/types';
import { spacesApi } from '@/infrastructure/api/spaces/spacesApi';

/** The new-space form: the key follows the name until someone types one. */
export function useCreateSpace(org: () => string, created: (space: Space) => void) {
  const qc = useQueryClient();
  const form = ref({ name: '', key: '', access: 'open' });
  const keyTouched = ref(false);
  watch(
    () => form.value.name,
    (name) => {
      if (!keyTouched.value) form.value.key = suggestKey(name);
    },
  );
  const create = useMutation({
    mutationFn: () => spacesApi.create(org(), { ...form.value, key: form.value.key.toUpperCase() }),
    onSuccess: (space) => {
      qc.invalidateQueries({ queryKey: ['spaces'] });
      created(space);
    },
  });
  return { form, keyTouched, create };
}
