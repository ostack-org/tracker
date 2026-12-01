<script setup lang="ts">
// A space's settings: its own (general, members) and how its work is set up.
import { WorkSettings } from '@/presentation/issues';
import { SpaceGeneralSection, SpaceMembersSection } from '@/presentation/spaces';

defineProps<{ org: string; space: string }>();
const extra = [
  { key: 'general', label: 'General' },
  { key: 'members', label: 'Members' },
];
</script>

<template>
  <WorkSettings :org="org" :space="space" :extra="extra">
    <template #section="{ section }">
      <SpaceGeneralSection v-if="section === 'general'" :org="org" :space="space" />
      <SpaceMembersSection v-else-if="section === 'members'" :org="org" :space="space" />
    </template>
  </WorkSettings>
</template>
