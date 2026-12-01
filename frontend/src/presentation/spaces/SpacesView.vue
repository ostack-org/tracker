<script setup lang="ts">
import { computed, ref } from 'vue';
import { KanbanSquare, Lock, Plus, Users, Workflow } from 'lucide-vue-next';
import {
  UiAvatar,
  UiButton,
  UiErrorBanner,
  UiSearchInput,
  UiWelcome,
  UiPageHeader,
} from '@/shared/ui';
import { useOrgRole } from '@/application/identity';
import { useSpaces } from '@/application/spaces/queries';
import { useMembership } from '@/application/spaces/useMembership';
import { accessLabel, canJoinSpace } from '@/domain/spaces/space';
import CreateSpaceDialog from './CreateSpaceDialog.vue';
import SpaceIcon from './SpaceIcon.vue';

const props = defineProps<{ org: string }>();
const spaces = useSpaces(() => props.org);
const { join, leave } = useMembership(() => props.org);
const error = computed(() => join.error.value?.message ?? leave.error.value?.message);
const busy = computed(() => join.isPending.value || leave.isPending.value);
const q = ref('');
const creating = ref(false);
const { canWrite } = useOrgRole(() => props.org);
// No spaces at all, as opposed to none matching the search.
const empty = computed(() => spaces.data.value?.length === 0);
const welcome = [
  { icon: KanbanSquare, text: 'Its own work items, boards and sprints' },
  { icon: Workflow, text: 'A workflow and fields that fit how the team works' },
  { icon: Users, text: 'Open to the whole organization, or private to its members' },
];
const rows = computed(() => {
  const t = q.value.trim().toLowerCase();
  return (spaces.data.value ?? []).filter(
    (s) => !t || s.name.toLowerCase().includes(t) || s.key.toLowerCase().includes(t),
  );
});
</script>

<template>
  <UiWelcome
    v-if="empty"
    eyebrow="Spaces"
    title="Give your team a place to work."
    description="A space holds one team’s or one product’s work. Start with one; you can add more as you grow."
    :points="welcome"
  >
    <UiButton v-if="canWrite" variant="primary" size="lg" @click="creating = true"
      ><Plus :size="18" /> Create your first space</UiButton
    >
    <p v-else class="text-sm text-subtlest">Members can create spaces.</p>
  </UiWelcome>
  <div v-else class="page">
    <UiPageHeader title="Spaces" class="mb-5">
      <template #actions>
        <UiButton v-if="canWrite" variant="primary" @click="creating = true"
          ><Plus :size="16" /> New space</UiButton
        >
      </template>
    </UiPageHeader>
    <UiSearchInput v-model="q" label="Search spaces" class="mb-4 w-56" />
    <p v-if="spaces.isError.value" class="error-text" role="alert">
      {{ spaces.error.value?.message }}
    </p>
    <UiErrorBanner
      v-if="error"
      class="mb-4"
      @dismiss="
        join.reset();
        leave.reset();
      "
      >{{ error }}</UiErrorBanner
    >
    <div class="overflow-x-auto">
      <table class="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr>
            <th class="table-head">Name</th>
            <th class="table-head w-32">Key</th>
            <th class="table-head w-40">Access</th>
            <th class="table-head w-60">Space lead</th>
            <th class="table-head w-28"><span class="sr-only">Membership</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in rows" :key="s.key" class="h-10 border-b border-border hover:bg-hover">
            <td class="px-2">
              <RouterLink :to="`/${org}/spaces/${s.key}`" class="flex items-center gap-2"
                ><SpaceIcon :space="s" :size="24" /><span class="row-link">{{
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
            <td class="px-2 text-right">
              <UiButton
                v-if="canJoinSpace(s)"
                size="sm"
                :disabled="busy"
                @click="join.mutate(s.key)"
                >Join</UiButton
              >
              <UiButton
                v-else-if="s.member"
                size="sm"
                variant="subtle"
                :disabled="busy"
                @click="leave.mutate(s.key)"
                >Leave</UiButton
              >
            </td>
          </tr>
          <tr v-if="spaces.data.value && !rows.length">
            <td colspan="5" class="empty">No spaces match.</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
  <CreateSpaceDialog v-if="creating" :org="org" @close="creating = false" />
</template>
