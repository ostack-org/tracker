<script setup lang="ts">
// Status updates. The latest sets the project's or initiative's health.
import { askToConfirm } from '@/shared/ui';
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
async function remove(id: string) {
  if (await askToConfirm({ title: 'Delete this update?', action: 'Delete', danger: true }))
    feed.remove(id);
}
</script>

<template>
  <div>
    <UpdateComposer v-if="canWrite" :feed="feed" />
    <p v-if="feed.updates.data && !feed.updates.data.length" class="empty">No updates yet.</p>
    <ol class="space-y-4">
      <UpdateItem v-for="u in feed.updates.data" :key="u.id" :update="u" @remove="remove(u.id)" />
    </ol>
  </div>
</template>
