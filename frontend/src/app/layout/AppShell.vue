<script setup lang="ts">
// The frame around an organization's pages: navigation, the open work item and
// the create-space dialog. It keeps live updates flowing while it is shown.
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useOrgRole, useSession } from '@/application/identity';
import { useLiveUpdates } from '@/application/issues';
import { AgentRunProperties } from '@/presentation/agents';
import { IssueDialog } from '@/presentation/issues';
import { IssuePlanningFields } from '@/presentation/projects';
import { CreateSpaceDialog } from '@/presentation/spaces';
import { useIssueLink } from '@/shared/composables/useIssueLink';
import SideNav from './SideNav.vue';
import TopNav from './TopNav.vue';
import { useSidebar } from './useSidebar';

const props = defineProps<{ org: string }>();
const route = useRoute();
const session = useSession();
onMounted(() => session.load());

const { current } = useOrgRole(() => props.org);
useLiveUpdates(() => props.org);
const openIssue = computed(() =>
  typeof route.query.issue === 'string' ? route.query.issue : null,
);
const { closeIssue } = useIssueLink();
const sidebar = useSidebar();
const newSpace = ref(false);
</script>

<template>
  <div class="flex h-full flex-col">
    <TopNav
      :org="org"
      :org-name="current?.name ?? org"
      :org-logo="current?.logo"
      @toggle-sidebar="sidebar = !sidebar"
    />
    <div class="flex min-h-0 flex-1">
      <SideNav
        v-if="sidebar"
        :org="org"
        class="max-md:fixed max-md:inset-y-0 max-md:top-14 max-md:z-30 max-md:shadow-overlay"
        @new-space="newSpace = true"
      />
      <main class="min-w-0 flex-1 overflow-auto">
        <RouterView
          :key="typeof route.params.space === 'string' ? `space:${route.params.space}` : route.path"
        />
      </main>
    </div>
    <IssueDialog v-if="openIssue" :org="org" :issue-key="openIssue" @close="closeIssue">
      <template #agent="{ issueKey }"
        ><AgentRunProperties :org="org" :issue-key="issueKey"
      /></template>
      <template #planning="slot"><IssuePlanningFields :org="org" v-bind="slot" /></template>
    </IssueDialog>
    <CreateSpaceDialog v-if="newSpace" :org="org" @close="newSpace = false" />
  </div>
</template>
