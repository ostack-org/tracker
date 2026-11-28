<script setup lang="ts">
// Comments, history, both, or what a coding agent did.
import { computed } from 'vue';
import { UiAgentMark, UiButton } from '@/shared/ui';
import { useActivity } from '@/application/issues/useActivity';
import ActivityEntry from './ActivityEntry.vue';
import CommentForm from './CommentForm.vue';
import { useDialog } from './context';

const { work } = useDialog();
const activity = useActivity(work);
const { tab, entries, agent } = activity;
const tabs = computed(() => [
  { key: 'all' as const, label: 'All' },
  { key: 'comments' as const, label: 'Comments' },
  { key: 'history' as const, label: 'History' },
  ...(agent.value ? [{ key: 'agent' as const, label: 'Agent' }] : []),
]);
const empty = computed(() => (tab.value === 'comments' ? 'No comments yet.' : 'No activity yet.'));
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
        ><UiAgentMark v-if="t.key === 'agent' && agent" :agent="agent" :size="14" />{{
          t.label
        }}</UiButton
      >
    </div>
    <CommentForm v-if="tab === 'all' || tab === 'comments'" :activity="activity" />
    <ActivityEntry
      v-for="a in entries"
      :key="a.kind + a.at + (a.kind === 'comment' ? a.c.id : '')"
      :entry="a"
      :own="a.kind === 'comment' && a.c.author?.id === work.session.me?.user.id"
      @remove="(id) => activity.remove.mutate(id)"
    />
    <p v-if="!entries.length" class="text-sm text-subtlest">{{ empty }}</p>
  </div>
</template>
