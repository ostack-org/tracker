<script setup lang="ts">
// Who belongs to the organization, and the link that lets more people join.
import { UiAvatar, UiLozenge } from '@/shared/ui';
import { useMembers, useOrgRole } from '@/application/identity';
import InviteLinkPanel from '../InviteLinkPanel.vue';

const props = defineProps<{ org: string }>();
const { isAdmin } = useOrgRole(() => props.org);
const members = useMembers(() => props.org);
</script>

<template>
  <section class="mb-10">
    <h2 class="section-title mb-1">Members</h2>
    <p class="mb-4 text-sm text-subtle">Everyone in the organization and their agents.</p>

    <template v-if="isAdmin">
      <h3 class="group-title mb-2">Invite people</h3>
      <InviteLinkPanel :org="org" class="mb-8 max-w-xl" />
    </template>

    <div v-if="members.isPending.value" class="text-sm text-subtlest">Loading…</div>
    <ul v-else class="divide-y divide-border rounded-md border border-border">
      <li
        v-for="m in members.data.value"
        :key="m.id"
        class="flex items-center gap-3 px-4 py-2.5 text-sm"
      >
        <UiAvatar :person="m" />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-medium text-text">{{ m.display_name }}</span>
          <span v-if="m.email" class="block truncate text-xs text-subtle">{{ m.email }}</span>
        </span>
        <UiLozenge>{{ m.role }}</UiLozenge>
      </li>
    </ul>
  </section>
</template>
