<script setup lang="ts">
import { computed, ref } from 'vue';
import { Lock } from 'lucide-vue-next';
import { UiAvatar, UiSearchInput } from '@/shared/ui';
import { useSpaces } from '@/application/spaces/queries';
import { accessLabel } from '@/domain/spaces/space';
import SpaceIcon from './SpaceIcon.vue';

const props = defineProps<{ org: string }>();
const spaces = useSpaces(() => props.org);
const q = ref('');
const rows = computed(() => {
  const t = q.value.trim().toLowerCase();
  return (spaces.data.value ?? []).filter(
    (s) => !t || s.name.toLowerCase().includes(t) || s.key.toLowerCase().includes(t),
  );
});
</script>

<template>
  <div class="px-6 py-6 max-sm:px-4">
    <h1 class="mb-6 text-2xl font-medium text-text">Spaces</h1>
    <UiSearchInput v-model="q" label="Search spaces" class="mb-4 w-56" />
    <p v-if="spaces.isError.value" class="text-danger">{{ spaces.error.value?.message }}</p>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr>
            <th class="table-head">Name</th>
            <th class="table-head w-32">Key</th>
            <th class="table-head w-40">Access</th>
            <th class="table-head w-60">Space lead</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in rows" :key="s.key" class="h-12 border-b border-border hover:bg-hover">
            <td class="px-2">
              <RouterLink :to="`/${org}/spaces/${s.key}`" class="flex items-center gap-2"
                ><SpaceIcon :space="s" :size="24" /><span class="link font-medium">{{
                  s.name
                }}</span></RouterLink
              >
            </td>
            <td class="px-2 text-text">{{ s.key }}</td>
            <td class="px-2 text-text">
              <span class="inline-flex items-center gap-1.5"
                ><Lock v-if="s.access === 'private'" :size="14" class="text-subtle" />{{
                  accessLabel(s.access)
                }}</span
              >
            </td>
            <td class="px-2">
              <div class="flex items-center gap-2">
                <UiAvatar :person="s.lead" :size="24" /><span :class="!s.lead && 'text-subtlest'">{{
                  s.lead?.display_name ?? 'No lead'
                }}</span>
              </div>
            </td>
          </tr>
          <tr v-if="spaces.data.value && !rows.length">
            <td colspan="4" class="p-10 text-center text-subtlest">No spaces match.</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
