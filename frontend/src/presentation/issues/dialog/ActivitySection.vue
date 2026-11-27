<script setup lang="ts">
// Comments, history, or both.
import { UiButton } from '@/shared/ui';
import { useActivity } from '@/application/issues/useActivity';
import ActivityEntry from './ActivityEntry.vue';
import CommentForm from './CommentForm.vue';
import { useDialog } from './context';

const { work } = useDialog();
const activity = useActivity(work);
const { tab, entries } = activity;
const tabs = [
  { key: 'all', label: 'All' },
  { key: 'comments', label: 'Comments' },
  { key: 'history', label: 'History' },
] as const;
</script>

<template>
  <div>
    <h3 class="mb-2 font-semibold text-text">Activity</h3>
    <div class="mb-4 flex gap-1" role="tablist">
      <UiButton
        v-for="t in tabs"
        :key="t.key"
        role="tab"
        :aria-selected="tab === t.key"
        size="sm"
        class="h-7 px-2.5"
        :variant="tab === t.key ? 'neutral' : 'subtle'"
        :selected="tab === t.key"
        @click="tab = t.key"
        >{{ t.label }}</UiButton
      >
    </div>
    <CommentForm v-if="tab !== 'history'" :activity="activity" />
    <ActivityEntry
      v-for="a in entries"
      :key="a.kind + a.at + (a.kind === 'comment' ? a.c.id : '')"
      :entry="a"
      :own="a.kind === 'comment' && a.c.author?.id === work.session.me?.user.id"
      @remove="(id) => activity.remove.mutate(id)"
    />
    <p v-if="!entries.length" class="text-sm text-subtlest">No activity yet.</p>
  </div>
</template>
