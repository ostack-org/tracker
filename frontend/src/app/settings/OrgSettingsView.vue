<script setup lang="ts">
// The organization's settings: its own (general, members) and the templates
// every space's work starts from.
import { OrgGeneralSection, OrgMembersSection } from '@/presentation/identity';
import { WorkSettings } from '@/presentation/issues';

defineProps<{ org: string }>();
const extra = [
  { key: 'general', label: 'General' },
  { key: 'members', label: 'Members' },
];
</script>

<template>
  <WorkSettings :org="org" :extra="extra">
    <template #section="{ section }">
      <OrgGeneralSection v-if="section === 'general'" :org="org" />
      <OrgMembersSection v-else-if="section === 'members'" :org="org" />
    </template>
  </WorkSettings>
</template>
