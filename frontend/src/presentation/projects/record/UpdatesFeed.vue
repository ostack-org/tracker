<script setup lang="ts">
// Status updates. The latest sets the project's or initiative's health.
import { useUpdateFeed } from '@/application/projects/useUpdateFeed';
import type { PlanKind } from '@/domain/projects/types';
import UpdateComposer from './UpdateComposer.vue';
import UpdateItem from './UpdateItem.vue';

const props = defineProps<{ org: string; kind: PlanKind; id: string; canWrite: boolean }>();
const feed = useUpdateFeed(
  () => props.org,
  props.kind,
  () => props.id,
);
function remove(id: string) {
  if (confirm('Delete this update?')) feed.remove(id);
}
</script>

<template>
  <div>
    <UpdateComposer v-if="canWrite" :feed="feed" />
    <p
      v-if="feed.updates.data && !feed.updates.data.length"
      class="py-6 text-center text-sm text-subtlest"
    >
      No updates yet.
    </p>
    <ol class="space-y-4">
      <UpdateItem v-for="u in feed.updates.data" :key="u.id" :update="u" @remove="remove(u.id)" />
    </ol>
  </div>
</template>
